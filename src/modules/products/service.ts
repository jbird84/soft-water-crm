import "server-only";
import { db, unwrap } from "@/lib/server/db";
import { UserError } from "@/lib/result";

export type Billing = "one_time" | "recurring";

export type Product = {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  billing: Billing;
  intervalMonths: number | null;
  imagePath: string | null;
  active: boolean;
};

type Row = {
  id: string;
  name: string;
  description: string;
  price_cents: number;
  billing: Billing;
  interval_months: number | null;
  image_path: string | null;
  active: boolean;
};

const toProduct = (r: Row): Product => ({
  id: r.id,
  name: r.name,
  description: r.description,
  priceCents: r.price_cents,
  billing: r.billing,
  intervalMonths: r.interval_months,
  imagePath: r.image_path,
  active: r.active,
});

export async function listProducts(): Promise<Product[]> {
  const rows = unwrap(await db().from("products").select("*").order("active", { ascending: false }).order("name")) as Row[];
  return rows.map(toProduct);
}

export type ProductInput = {
  name: string;
  description: string;
  priceCents: number;
  billing: Billing;
  intervalMonths: number | null;
};

function clean(input: ProductInput) {
  const name = input.name.trim();
  if (!name) throw new UserError("Give the product a name.");
  if (!Number.isInteger(input.priceCents) || input.priceCents < 0) throw new UserError("Enter a valid price.");
  const recurring = input.billing === "recurring";
  const interval = recurring ? input.intervalMonths : null;
  if (recurring && (!interval || interval < 1 || interval > 24)) throw new UserError("Pick how often it repeats.");
  return {
    name,
    description: input.description.trim(),
    price_cents: input.priceCents,
    billing: input.billing,
    interval_months: interval,
  };
}

export async function getProductImage(id: string): Promise<string | null> {
  const { data } = await db().from("products").select("image_path").eq("id", id).maybeSingle();
  return data?.image_path ?? null;
}

/** image: the new photo's path, null to remove it, undefined to leave it. */
export async function addProduct(input: ProductInput, image?: string | null) {
  unwrap(await db().from("products").insert({ ...clean(input), image_path: image ?? null }));
}

/** keepPrice: the caller may not change prices, so the stored price stays. */
export async function updateProduct(
  id: string,
  input: ProductInput & { active: boolean },
  { keepPrice = false, image }: { keepPrice?: boolean; image?: string | null } = {},
) {
  const patch: Partial<Row> = { ...clean(input), active: input.active };
  if (keepPrice) delete patch.price_cents;
  if (image !== undefined) patch.image_path = image;
  unwrap(await db().from("products").update(patch).eq("id", id));
}

/** Returns the deleted product's photo path, to clean up. */
export async function deleteProduct(id: string): Promise<string | null> {
  const image = await getProductImage(id);
  const { error } = await db().from("products").delete().eq("id", id);
  // Once customers are signed up for it, it can only be turned off.
  if (error?.code === "23503") throw new UserError("Customers use this product. Turn it off instead.");
  if (error) throw new Error(error.message);
  return image;
}

export function billingLabel(p: Pick<Product, "billing" | "intervalMonths">) {
  if (p.billing === "one_time") return "One-time";
  return p.intervalMonths === 1 ? "Every month" : `Every ${p.intervalMonths} months`;
}
