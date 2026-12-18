"use client";

import { useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The card, exactly as the server will render it.
 *
 * The API returns the filled template (fonts, photo, signature and QR inlined),
 * and the template lays itself out with the same fitting script the server's
 * Chromium runs — so this preview IS the download, not an approximation.
 *
 * The iframe is sandboxed with scripts but WITHOUT allow-same-origin: the card
 * runs in an opaque origin and cannot read the dashboard's cookies or storage.
 * It is drawn at its native 1275 x 2022 and scaled down to the container.
 */
export default function CardPreviewFrame({
  html,
  width = 1275,
  height = 2022,
  loading = false,
  className = "",
  title = "ID card preview",
}: {
  html?: string;
  width?: number;
  height?: number;
  loading?: boolean;
  className?: string;
  title?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [width]);

  return (
    <div
      ref={box}
      className={`relative w-full ${className}`}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {loading || !html ? (
        <Skeleton className="absolute inset-0 rounded-[14px]" />
      ) : (
        scale > 0 && (
          <iframe
            title={title}
            srcDoc={html}
            sandbox="allow-scripts"
            scrolling="no"
            className="absolute left-0 top-0 border-0 bg-transparent pointer-events-none select-none"
            style={{
              width,
              height,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
              // Soft shadow on the card itself, outside the iframe's paint.
              filter: "drop-shadow(0 18px 40px rgba(10, 14, 18, 0.25))",
            }}
          />
        )
      )}
    </div>
  );
}
