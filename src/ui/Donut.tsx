"use client";

import { useState } from "react";

export type Slice = { label: string; value: number; color: string; display: string };

const SIZE = 180;
const STROKE = 26;
const R = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;
const GAP = 2; // px of surface between slices

/**
 * A donut with the total in the middle and a legend that names every slice
 * with its value and share, so nothing depends on color alone. Hover a slice
 * or a legend row to highlight it.
 */
export function Donut({ slices, centerLabel, centerValue }: { slices: Slice[]; centerLabel: string; centerValue: string }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const shown = slices.filter((s) => s.value > 0);
  const focus = hovered ? shown.find((s) => s.label === hovered) : null;

  const lengths = shown.map((slice) => (slice.value / total) * CIRCUMFERENCE);
  const arcs = shown.map((slice, i) => ({
    slice,
    dash: Math.max(0, lengths[i] - (shown.length > 1 ? GAP : 0)),
    offset: lengths.slice(0, i).reduce((sum, l) => sum + l, 0),
  }));

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
      <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="-rotate-90" role="img" aria-label={`${centerLabel}: ${centerValue}`}>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="var(--surface-muted)" strokeWidth={STROKE} />
          {arcs.map(({ slice, dash, offset }) => (
            <circle
              key={slice.label}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke={slice.color}
              strokeWidth={hovered === slice.label ? STROKE + 6 : STROKE}
              strokeDasharray={`${dash} ${CIRCUMFERENCE - dash}`}
              strokeDashoffset={-offset}
              opacity={hovered && hovered !== slice.label ? 0.35 : 1}
              className="cursor-pointer transition-all"
              onMouseEnter={() => setHovered(slice.label)}
              onMouseLeave={() => setHovered(null)}
            >
              <title>{`${slice.label}: ${slice.display}`}</title>
            </circle>
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-semibold text-ink">{focus ? focus.display : centerValue}</span>
          <span className="max-w-24 text-xs text-muted">{focus ? focus.label : centerLabel}</span>
        </div>
      </div>

      <ul className="w-full space-y-2 text-sm">
        {slices.map((slice) => (
          <li
            key={slice.label}
            className={`flex items-center gap-3 rounded-lg px-2 py-1 ${hovered === slice.label ? "bg-surface-muted" : ""}`}
            onMouseEnter={() => setHovered(slice.label)}
            onMouseLeave={() => setHovered(null)}
          >
            <span className="size-3 shrink-0 rounded-sm" style={{ background: slice.color }} />
            <span className="flex-1 text-body">{slice.label}</span>
            <span className="font-semibold text-ink">{slice.display}</span>
            <span className="w-10 text-right text-xs text-muted">
              {total > 0 ? `${Math.round((slice.value / total) * 100)}%` : "—"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
