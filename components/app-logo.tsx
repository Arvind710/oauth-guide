"use client";

import { useEffect, useRef, useState } from "react";
import { logoKey, logoSrc } from "@/lib/logo";
import { cn } from "@/lib/utils";

/**
 * An app's logo (A44), decorative (the app's name is always next to it). In a
 * box for large sizes; small ones sit inline with text. If there is no logo,
 * or it fails to load, the app's first letter is shown instead.
 */
export function AppLogo({
  product,
  domain,
  size = 20,
  boxed = false,
  className,
}: {
  product: string;
  domain?: string;
  size?: number;
  boxed?: boolean;
  className?: string;
}) {
  const key = logoKey({ product, domain });
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // A logo that failed before hydration never fires onError: check once mounted.
  useEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  const frame = boxed ? "rounded-lg border bg-white p-1.5" : "rounded-[4px] dark:bg-white dark:p-px";
  const style = { width: size, height: size };
  if (!key || failed)
    return (
      <span
        aria-hidden="true"
        data-app-logo="letter"
        style={{ ...style, fontSize: Math.round(size * (boxed ? 0.42 : 0.6)) }}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-md bg-muted font-semibold text-muted-foreground uppercase",
          className,
        )}
      >
        {product.trim().charAt(0)}
      </span>
    );
  return (
    // A plain <img>: tiny, already sized, and served by our own route; next/image adds nothing here.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={img}
      src={logoSrc(key)}
      alt=""
      data-app-logo={key}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      style={style}
      className={cn("inline-block shrink-0 object-contain", frame, className)}
    />
  );
}
