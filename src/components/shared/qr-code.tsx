import * as React from "react";

import { encode } from "uqr";

/**
 * A QR code, drawn here and sent nowhere. Dark on white in both themes, with
 * its quiet edge: scanners do not all read one the other way round.
 */
export function QrCode({ value, label }: { value: string; label: string }) {
  const { size, path } = React.useMemo(() => {
    const code = encode(value, { ecc: "M", border: 4 });
    return {
      size: code.size,
      path: code.data
        .flatMap((row, y) =>
          row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")),
        )
        .join(""),
    };
  }, [value]);

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="bg-qr-paper text-qr-ink rounded-control mx-auto block w-full max-w-60"
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}
