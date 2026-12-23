"use client";

import { useState, useTransition } from "react";
import { setShippedAction } from "@/modules/customer-products/actions";
import { Button } from "@/ui/Button";

/** "Mark shipped" on a delivery; once shipped, a small "Undo". */
export function ShipButton({ customerProductId, arrival, shipped }: { customerProductId: string; arrival: string; shipped: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const toggle = () =>
    start(async () => {
      const result = await setShippedAction(customerProductId, arrival, !shipped);
      setError(result.ok ? null : result.error);
    });

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      {shipped ? (
        <p className="text-sm font-semibold text-brand-strong">
          ✓ Shipped{" "}
          <button type="button" onClick={toggle} disabled={pending} className="ml-1 text-xs font-medium text-muted underline hover:text-ink">
            Undo
          </button>
        </p>
      ) : (
        <Button size="sm" onClick={toggle} disabled={pending}>
          Mark shipped
        </Button>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
