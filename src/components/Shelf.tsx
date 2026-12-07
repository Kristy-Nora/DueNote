import type { ReactNode } from "react";
import { useWidth } from "../hooks";

interface Props<T> {
  title: string;
  hint?: string;
  items: T[];
  itemWidth: number;
  gap?: number;
  render: (item: T) => ReactNode;
  getKey: (item: T) => string;
}

/** A labelled bookshelf: items are laid out in rows, each row standing on its own plank. */
export function Shelf<T>({ title, hint, items, itemWidth, gap = 22, render, getKey }: Props<T>) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const pad = width < 480 ? 16 : 36; // matches .shelf-items side padding
  const inner = Math.max(0, width - pad);
  const perRow = Math.max(1, Math.floor((inner + gap) / (itemWidth + gap)));
  // Stretch cards so each full row fills its plank, but never more than 25% wider than requested.
  const w = Math.min(itemWidth * 1.25, (inner - gap * (perRow - 1)) / perRow);
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += perRow) rows.push(items.slice(i, i + perRow));

  return (
    <section className="shelf" ref={ref}>
      <div className="shelf-label">
        <span>{title}</span>
        {hint && <span className="shelf-hint">{hint}</span>}
      </div>
      {width > 0 &&
        rows.map((row, i) => (
          <div className="shelf-row" key={i}>
            <div className="shelf-items" style={{ gap }}>
              {row.map((it) => (
                <div key={getKey(it)} style={{ width: w }}>
                  {render(it)}
                </div>
              ))}
            </div>
            <div className="shelf-plank" />
          </div>
        ))}
    </section>
  );
}
