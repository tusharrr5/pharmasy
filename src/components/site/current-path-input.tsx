"use client";

import { usePathname, useSearchParams } from "next/navigation";

/**
 * Hidden "next" field holding the live route. The server-rendered fallback (from the
 * layout) can be stale after client-side navigation, because layouts do not re-render.
 */
export function CurrentPathInput({ fallback }: { fallback: string }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const qs = search?.toString();
  const value = pathname ? `${pathname}${qs ? `?${qs}` : ""}` : fallback;
  return <input type="hidden" name="next" value={value} />;
}
