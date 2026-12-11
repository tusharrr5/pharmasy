"use client";

import Image from "next/image";
import { UserRound } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Pharmacy logo with a typographic fallback. If the uploaded logo is missing or fails to load,
 * the pharmacy's initials are shown instead — never a broken-image icon.
 */
export function LogoMark({ src, name, size = 44, className }: { src: string | null; name: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .replace(/[—–-].*$/, "")
    .split(/\s+/)
    .filter((w) => /^[\p{L}\p{N}]/u.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  if (!src || failed) {
    return (
      <span
        aria-hidden
        className={cn("flex shrink-0 items-center justify-center rounded-xl bg-brand font-display text-lg font-semibold text-brand-foreground", className)}
        style={{ width: size, height: size }}
      >
        {initials || "Rx"}
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt=""
      width={size}
      height={size}
      unoptimized
      onError={() => setFailed(true)}
      className={cn("shrink-0 rounded-xl border border-border bg-card object-contain", className)}
      style={{ width: size, height: size }}
    />
  );
}

/** Pharmacist portrait (4:5). A neutral silhouette is shown when no photo exists or it fails to load. */
export function Portrait({ src, alt, width = 96, className }: { src: string | null; alt: string; width?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const height = Math.round(width * 1.25);
  if (!src || failed) {
    return (
      <span
        role="img"
        aria-label={alt}
        className={cn("flex shrink-0 items-center justify-center rounded-xl border border-border bg-brand-tint text-brand/60", className)}
        style={{ width, height }}
      >
        <UserRound aria-hidden className="size-1/3" strokeWidth={1.5} />
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={height}
      unoptimized
      onError={() => setFailed(true)}
      className={cn("shrink-0 rounded-xl border border-border bg-brand-tint object-cover", className)}
      style={{ width, height }}
    />
  );
}
