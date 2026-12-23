import { addDays, addMonths } from "@/lib/dates";

/** Each delivery ships this many days before it should arrive. */
export const SHIP_DAYS_BEFORE_ARRIVAL = 14;

export type Delivery = { arrival: string; shipDate: string };

/**
 * The deliveries of one product on a customer that ship between from and to
 * (YYYY-MM-DD, inclusive). A one-time product arrives once; a repeating one
 * every intervalMonths from its first arrival.
 */
export function shipmentsBetween(
  item: { firstArrival: string; intervalMonths: number | null },
  from: string,
  to: string,
): Delivery[] {
  const deliveries: Delivery[] = [];
  for (let n = 0; ; n++) {
    const arrival = item.intervalMonths ? addMonths(item.firstArrival, n * item.intervalMonths) : item.firstArrival;
    const shipDate = addDays(arrival, -SHIP_DAYS_BEFORE_ARRIVAL);
    if (shipDate > to) break;
    if (shipDate >= from) deliveries.push({ arrival, shipDate });
    if (!item.intervalMonths) break;
  }
  return deliveries;
}

/** The next arrival on or after a date, or null when a one-time item already came. */
export function nextArrival(item: { firstArrival: string; intervalMonths: number | null }, onOrAfter: string): string | null {
  if (item.firstArrival >= onOrAfter) return item.firstArrival;
  if (!item.intervalMonths) return null;
  for (let n = 1; ; n++) {
    const arrival = addMonths(item.firstArrival, n * item.intervalMonths);
    if (arrival >= onOrAfter) return arrival;
  }
}
