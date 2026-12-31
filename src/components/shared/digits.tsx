import * as React from "react";

import { rollPlaces } from "@/lib/roll";

/** A figure whose changed digits roll from the last one into place. */
export function Digits({
  text,
  from,
  up,
}: {
  text: string;
  from: string;
  up: boolean;
}) {
  const places = rollPlaces(from, text, up);
  const rolling = places.flatMap(({ strip }, index) => (strip ? [index] : []));
  return places.map(({ char, strip }, index) =>
    strip ? (
      <span
        key={index}
        className="roll"
        data-strip={strip.join("\n")}
        style={
          {
            "--roll-by": strip.length - 1,
            // The units first, the way a counter turns over.
            "--roll-wait": `${(rolling.length - 1 - rolling.indexOf(index)) * 20}ms`,
          } as React.CSSProperties
        }
      >
        {char}
      </span>
    ) : (
      <React.Fragment key={index}>{char}</React.Fragment>
    ),
  );
}
