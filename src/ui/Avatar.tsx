import { imageUrl } from "@/lib/images";

const SIZES = { sm: "size-8", md: "size-10", lg: "size-16" } as const;
type Size = keyof typeof SIZES;

/** A person's photo, or a generic profile picture when there isn't one. */
export function Avatar({ path, name, size = "md" }: { path?: string | null; name: string; size?: Size }) {
  const src = imageUrl(path);
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- small, already resized on upload
    return <img src={src} alt={name} className={`${SIZES[size]} shrink-0 rounded-full object-cover`} />;
  }
  return (
    <span role="img" aria-label={name} className={`${SIZES[size]} inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-soft text-brand-strong`}>
      <svg viewBox="0 0 24 24" className="mt-[18%] size-[90%]" fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="8" r="4.2" />
        <path d="M3.5 21.5c0-4.7 3.8-8 8.5-8s8.5 3.3 8.5 8z" />
      </svg>
    </span>
  );
}

/** A product's photo, or a generic box when there isn't one. */
export function ProductThumb({ path, name, size = "md" }: { path?: string | null; name: string; size?: Size }) {
  const src = imageUrl(path);
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- small, already resized on upload
    return <img src={src} alt={name} className={`${SIZES[size]} shrink-0 rounded-lg object-cover`} />;
  }
  return (
    <span role="img" aria-label={name} className={`${SIZES[size]} inline-flex shrink-0 items-center justify-center rounded-lg bg-surface-muted text-muted`}>
      <svg viewBox="0 0 24 24" className="size-1/2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2.8 20.5 7v10L12 21.2 3.5 17V7z" />
        <path d="M3.5 7 12 11.2 20.5 7M12 11.2v10" />
      </svg>
    </span>
  );
}
