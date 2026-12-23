"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A centered dialog. Escape and the backdrop close it. What's inside is
 * thrown away on close, so a cancelled form opens empty next time.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      // Keep typing and clicking in here from reaching a parent (e.g. a draggable card).
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-surface p-0 shadow-xl backdrop:bg-ink/40"
    >
      <div className="p-6">
        <h2 className="mb-4 text-lg font-semibold text-ink">{title}</h2>
        {open && children}
      </div>
    </dialog>
  );
}

export type Resettable = { reset: () => void };

/**
 * For a button that opens a dialog: reset() starts the whole thing over,
 * so typed values, photos, and errors from a cancelled try don't come back
 * the next time it opens. Call it instead of just closing.
 */
export function withReset<P extends object>(Component: (props: P & Resettable) => ReactNode) {
  return function Reset(props: P) {
    const [key, setKey] = useState(0);
    return <Component key={key} {...props} reset={() => setKey((k) => k + 1)} />;
  };
}
