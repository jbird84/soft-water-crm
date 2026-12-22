# Soft Water Pros CRM

Leads, follow-ups, customers, products and payments for Soft Water Pros.
Next.js (App Router) + Supabase (database and sign-in) + Stripe.

## How it's organized

```
src/
  app/            Pages and API routes. Thin: they read data and render.
    (crm)/        Signed-in tabs (Overview, Leads, Follow-ups, Customers, ...)
    api/intake    Website orders come in here
    api/stripe    Stripe webhook: records payments
  modules/        One folder per area. Each has:
    service.ts      the rules and database access (server only)
    actions.ts      server actions the pages call (check permissions first)
  lib/            Small shared helpers (money, phone, dates, results)
  ui/             Shared building blocks (buttons, fields, modal, donut)
supabase/migrations/   Database changes, run in order
scripts/test-sql.mjs   Runs the migrations in an in-memory Postgres and checks them
```

Rules worth knowing:

- The browser never talks to the database. Every table has row level
  security on with no policies; the server uses the service role after
  checking the user's role (`modules/auth`).
- Roles and what they can do live in `modules/auth/permissions.ts`.
- Limited users only ever receive the amount still owed, never prices or
  amounts paid (`leadMoney` in `modules/leads/types.ts`).
- A contact is one phone number. Repeat orders join the same profile.

## Setup

1. Create a Supabase project. In its SQL editor, run each file in
   `supabase/migrations` in order.
2. Copy `.env.example` to `.env.local` and fill it in.
3. `npm install`, then `npm run dev`, and open http://localhost:3000/setup to
   create the first admin (works once).
4. In Stripe, add a webhook endpoint `https://<crm>/api/stripe/webhook` for
   `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
5. On the website (letsgoh2o.com), set `CRM_URL` and `CRM_INTAKE_SECRET`.

`node scripts/test-sql.mjs` checks the database functions without Supabase.
