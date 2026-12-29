// Runs the migrations against an in-memory Postgres (PGlite) with a stub of
// Supabase's auth schema and roles, then exercises the CRM functions.
// Usage: node scripts/test-sql.mjs
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";

const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
`);
const dir = new URL("../supabase/migrations/", import.meta.url);
for (const file of readdirSync(dir).sort()) {
  await db.exec(readFileSync(new URL(file, dir), "utf8"));
  console.log("ran", file);
}

const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const check = (label, cond) => {
  if (!cond) throw new Error("FAILED: " + label);
  console.log("ok", label);
};

const stage = async (key) => (await one("select id from pipeline_stages where system_key=$1", [key])).id;
const contact = await one("insert into contacts (phone, first_name) values ('+13145551234','Jane') returning id");
const lead = await one(
  "insert into leads (contact_id, stage_id, title, total_cents) values ($1,$2,'Water Softener',288800) returning id",
  [contact.id, await stage("unpaid")],
);
const pay = (amount, pi) =>
  one("select crm_record_payment($1,$2,$3,'deposit','stripe',$4,null,null) as r", [contact.id, lead.id, amount, pi]);
const leadStage = async () =>
  (await one("select s.system_key from leads l join pipeline_stages s on s.id=l.stage_id where l.id=$1", [lead.id])).system_key;

check("deposit recorded", (await pay(30000, "pi_1")).r === true);
check("moved to partial", (await leadStage()) === "partial");
check("retry ignored", (await pay(30000, "pi_1")).r === false);
check("paid_cents once", (await one("select paid_cents from leads where id=$1", [lead.id])).paid_cents === 30000);
await pay(258800, "pi_2");
check("moved to paid", (await leadStage()) === "paid");

let threw = false;
try { await db.query("select crm_complete_lead($1,'done',null)", [lead.id]); } catch { threw = true; }
check("can't complete outside Installed", threw);

await db.query("update leads set stage_id=$2 where id=$1", [lead.id, await stage("installed")]);
threw = false;
try { await db.query("select crm_complete_lead($1,'  ',null)", [lead.id]); } catch { threw = true; }
check("note required", threw);
await db.query("select crm_complete_lead($1,'Installed, customer happy',null)", [lead.id]);
check("customer_since set", (await one("select customer_since from contacts where id=$1", [contact.id])).customer_since);

const lead2 = await one(
  "insert into leads (contact_id, stage_id, title, total_cents) values ($1,$2,'Filter',5000) returning id",
  [contact.id, await stage("unpaid")],
);
await db.query("select crm_move_to_follow_up($1,'Not ready yet',null)", [lead2.id]);
check("follow_up", (await one("select status from leads where id=$1", [lead2.id])).status === "follow_up");
const stats = await one("select * from crm_stats(null, now() + interval '1 day')");
console.log(stats);
check("stats", stats.completed == 1 && stats.lost == 1 && stats.money_cents == 288800);
await db.query("select crm_reopen_lead($1,$2,null)", [lead2.id, await stage("unpaid")]);
check("reopened", (await one("select status from leads where id=$1", [lead2.id])).status === "open");
console.log((await db.query("select kind, body from activity order by created_at")).rows);

const c2 = await one("insert into contacts (phone, first_name) values ('+13145559999','Sam') returning id");
const lead3 = await one(
  "insert into leads (contact_id, stage_id, title) values ($1,$2,'Softener') returning id",
  [c2.id, await stage("paid")],
);
const since = async () => (await one("select customer_since from contacts where id=$1", [c2.id])).customer_since;
check("not a customer while Paid", !(await since()));
await db.query("update leads set stage_id=$2 where id=$1", [lead3.id, await stage("scheduled")]);
check("customer once Scheduled", await since());

const product = await one("insert into products (name, price_cents, billing, interval_months) values ('Salt',1000,'recurring',1) returning id");
await db.query("insert into customer_products (contact_id, product_id, quantity, first_arrival) values ($1,$2,3,'2027-01-31')", [c2.id, product.id]);
await db.query("insert into activity (contact_id, kind, body) values ($1,'product','Added Salt')", [c2.id]);
threw = false;
try { await db.query("delete from products where id=$1", [product.id]); } catch (e) { threw = e.code === "23503" || String(e.message).includes("foreign key"); }
check("product in use can't be deleted", threw);

// Contractor app: End job needs both photos, is the contractor's own, and is safe to retry.
const crew = await one("insert into contractors (name) values ('Mike') returning id");
const other = await one("insert into contractors (name) values ('Ann') returning id");
const job = await one(
  "insert into leads (contact_id, stage_id, title, contractor_id, install_date) values ($1,$2,'Softener',$3,'2027-01-05') returning id",
  [c2.id, await stage("scheduled"), crew.id],
);
const endJob = (who) => one("select crm_end_job($1,$2,now()) as r", [job.id, who]);
const fails = async (fn, text) => {
  try { await fn(); return false; } catch (e) { return String(e.message).includes(text); }
};
check("someone else can't end it", await fails(() => endJob(other.id), "not_your_job"));
check("needs photos", await fails(() => endJob(crew.id), "photos_missing"));
await db.query("insert into job_photos (id, lead_id, contractor_id, kind, path, taken_at) values (gen_random_uuid(),$1,$2,'start','a',now())", [job.id, crew.id]);
check("needs the end photo too", await fails(() => endJob(crew.id), "photos_missing"));
await db.query("insert into job_photos (id, lead_id, contractor_id, kind, path, taken_at) values (gen_random_uuid(),$1,$2,'end','b',now())", [job.id, crew.id]);
check("ended", (await endJob(crew.id)).r === true);
check("retry is harmless", (await endJob(crew.id)).r === false);
const ended = await one("select s.system_key, l.ended_by, l.arrived_at from leads l join pipeline_stages s on s.id=l.stage_id where l.id=$1", [job.id]);
check("moved to Installed", ended.system_key === "installed" && ended.ended_by === crew.id && ended.arrived_at);
check("logged once", (await one("select count(*)::int as n from activity where lead_id=$1 and kind='job'", [job.id])).n === 1);
// Tasks
const salt = await one("insert into products (name, price_cents) values ('Salt',1500) returning id");
const task = await one("insert into tasks (due_date, note, contact_id, lead_id) values ('2027-01-05','Call about salt',$1,$2) returning id", [contact.id, job.id]);
await db.query("insert into task_products (task_id, product_id) values ($1,$2)", [task.id, salt.id]);
check("blank task note refused", await fails(() => db.query("insert into tasks (due_date, note) values ('2027-01-05','  ')"), "check"));
await db.query("delete from leads where id=$1", [job.id]);
check("task outlives its job", (await one("select lead_id from tasks where id=$1", [task.id])).lead_id === null);
await db.query("delete from tasks where id=$1", [task.id]);
check("its products go with it", (await one("select count(*)::int as n from task_products")).n === 0);
// ─── Change counter ──────────────────────────────────────────────────────────
const changes = async () => Number((await one("select crm_change_count() as n")).n);
const before = await changes();
await db.query("update contacts set first_name = 'Janet' where id = $1", [contact.id]);
check("a write bumps the change counter", (await changes()) > before);
const still = await changes();
await db.query("select * from contacts");
check("a read leaves it alone", (await changes()) === still);
// ─── Leads that need attention ───────────────────────────────────────────────
const oldLead = async (key, hoursAgo) =>
  (await one(
    "insert into leads (contact_id, stage_id, title, created_at) values ($1,$2,'Water Softener', now() - make_interval(hours => $3)) returning id",
    [contact.id, await stage(key), hoursAgo],
  )).id;
const quiet = await oldLead("unpaid", 30);
const fresh = await oldLead("paid", 2);
const noted = await oldLead("paid", 30);
await db.query("insert into activity (contact_id, lead_id, kind, body) values ($1,$2,'note','Called them')", [contact.id, noted]);
const booked = await oldLead("scheduled", 30);
const done = await oldLead("installed", 30);
const take = async () => (await db.query("select lead_id from crm_take_stale_leads(24)")).rows.map((r) => r.lead_id);
const taken = await take();
check("a lead quiet for 24 hours is flagged", taken.includes(quiet));
check("new, noted, scheduled and installed leads aren't", ![fresh, noted, booked, done].some((id) => taken.includes(id)));
check("it isn't flagged again right away", !(await take()).includes(quiet));
await db.query("update leads set attention_alerted_at = now() - interval '25 hours' where id = $1", [quiet]);
check("it's flagged again a day later", (await take()).includes(quiet));

console.log("all good");
