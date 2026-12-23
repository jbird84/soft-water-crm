import "server-only";
import { formatDay } from "@/lib/dates";
import { db, unwrap } from "@/lib/server/db";
import { UserError } from "@/lib/result";
import { logActivity } from "../activity/service";
import type { Viewer } from "../auth/viewer";
import { billingLabel, type Billing } from "../products/service";
import { nextArrival, shipmentsBetween } from "./schedule";

/** A product a customer receives: once, or on repeat until cancelled. */
export type CustomerProduct = {
  id: string;
  contactId: string;
  productName: string;
  billing: Billing;
  intervalMonths: number | null;
  scheduleLabel: string;
  quantity: number;
  priceCents: number;
  firstArrival: string;
  note: string | null;
  cancelledAt: string | null;
};

/** One delivery to pack and ship. */
export type Shipment = {
  shipDate: string;
  arrival: string;
  customerProductId: string;
  contactId: string;
  contactName: string;
  phone: string;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  productName: string;
  quantity: number;
};

type Row = {
  id: string;
  contact_id: string;
  quantity: number;
  first_arrival: string;
  note: string | null;
  cancelled_at: string | null;
  product: { name: string; billing: Billing; interval_months: number | null; price_cents: number };
};

type ActiveRow = Row & {
  contact: {
    first_name: string;
    last_name: string;
    phone: string;
    address: string | null;
    city: string | null;
    state: string | null;
    zip: string | null;
  };
};

const toCustomerProduct = (r: Row): CustomerProduct => ({
  id: r.id,
  contactId: r.contact_id,
  productName: r.product.name,
  billing: r.product.billing,
  intervalMonths: r.product.interval_months,
  scheduleLabel: billingLabel({ billing: r.product.billing, intervalMonths: r.product.interval_months }),
  quantity: r.quantity,
  priceCents: r.product.price_cents,
  firstArrival: r.first_arrival,
  note: r.note,
  cancelledAt: r.cancelled_at,
});

const PRODUCT = "product:products(name, billing, interval_months, price_cents)";

/** A customer's products, current ones first. */
export async function listForContact(contactId: string): Promise<CustomerProduct[]> {
  const rows = unwrap(
    await db()
      .from("customer_products")
      .select(`*, ${PRODUCT}`)
      .eq("contact_id", contactId)
      .order("cancelled_at", { ascending: false, nullsFirst: true })
      .order("created_at", { ascending: false }),
  ) as unknown as Row[];
  return rows.map(toCustomerProduct);
}

/** Next arrival of a product on a customer, or null when it's done or cancelled. */
export function upcomingArrival(item: CustomerProduct, today: string): string | null {
  return item.cancelledAt ? null : nextArrival(item, today);
}

/** Every delivery that ships between from and to (inclusive), soonest first. */
export async function listShipments(from: string, to: string): Promise<Shipment[]> {
  const rows = unwrap(
    await db()
      .from("customer_products")
      .select(`*, ${PRODUCT}, contact:contacts(first_name, last_name, phone, address, city, state, zip)`)
      .is("cancelled_at", null),
  ) as unknown as ActiveRow[];

  return rows
    .flatMap((r) =>
      shipmentsBetween({ firstArrival: r.first_arrival, intervalMonths: r.product.interval_months }, from, to).map((d) => ({
        ...d,
        customerProductId: r.id,
        contactId: r.contact_id,
        contactName: [r.contact.first_name, r.contact.last_name].filter(Boolean).join(" ") || "No name",
        phone: r.contact.phone,
        address: r.contact.address,
        city: r.contact.city,
        state: r.contact.state,
        zip: r.contact.zip,
        productName: r.product.name,
        quantity: r.quantity,
      })),
    )
    .sort((a, b) => a.shipDate.localeCompare(b.shipDate) || a.contactName.localeCompare(b.contactName));
}

export type NewCustomerProduct = {
  contactId: string;
  productId: string;
  quantity: number;
  firstArrival: string;
  note?: string;
};

export async function addCustomerProduct(viewer: Viewer, input: NewCustomerProduct) {
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 99) {
    throw new UserError("Enter how many, from 1 to 99.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.firstArrival)) throw new UserError("Pick when it should arrive.");

  const { data: product } = await db().from("products").select("name, active").eq("id", input.productId).maybeSingle();
  if (!product?.active) throw new UserError("Pick a product that's turned on.");

  unwrap(
    await db().from("customer_products").insert({
      contact_id: input.contactId,
      product_id: input.productId,
      quantity: input.quantity,
      first_arrival: input.firstArrival,
      note: input.note?.trim() || null,
      created_by: viewer.id,
    }),
  );
  await logActivity({
    contactId: input.contactId,
    authorId: viewer.id,
    kind: "product",
    body: `Added ${input.quantity} × ${product.name}, first arriving ${formatDay(input.firstArrival)}`,
  });
}

/** Stops it for good: off the calendar and the ship list. */
export async function cancelCustomerProduct(viewer: Viewer, id: string) {
  const row = unwrap(
    await db()
      .from("customer_products")
      .update({ cancelled_at: new Date().toISOString() })
      .eq("id", id)
      .is("cancelled_at", null)
      .select(`contact_id, quantity, ${PRODUCT}`)
      .maybeSingle(),
  ) as Pick<Row, "contact_id" | "quantity" | "product"> | null;
  if (!row) throw new UserError("That product was already cancelled. Reload the page.");

  await logActivity({
    contactId: row.contact_id,
    authorId: viewer.id,
    kind: "product",
    body: `Cancelled ${row.quantity} × ${row.product.name}`,
  });
}
