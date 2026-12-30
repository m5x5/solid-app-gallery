import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { end, lastWhere, month, type Counts, type History, type Library } from "@/lib/technology-history";
import { cn } from "@/lib/utils";

export interface Line {
  lib: Library;
  color: string;
}

/** A share of fewer apps than this says little. */
const ENOUGH = 10;
const HEIGHT = 340;
const TOP = 12;
const FOOT = 44;
const LEFT = 34;
const time = (day: string) => Date.parse(day);
const LETTERS = "ABCDEFG";

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const seen = new ResizeObserver(() => setWidth(el.clientWidth));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Steps of an axis from 0 up to `max`, at most five of them. */
function steps(max: number): number[] {
  const step = [1, 2, 5, 10, 20, 25, 50].find((s) => max / s <= 5) ?? 100;
  return Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step);
}

/** How many apps named these libraries at the end of each quarter. The highlighted line stands out, the others step back. */
export function HistoryChart({ history, lines, which, share, open, onOpen }: { history: History; lines: Line[]; which: keyof Counts; share: boolean; open: string | null; onOpen: (key: string) => void }) {
  const [ref, width] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const { quarters } = history;
  const total = history.apps[which];
  const last = quarters.length - 1;
  const value = (l: Library, i: number) => (share ? (l[which][i] / total[i]) * 100 : l[which][i]);

  // From the year the first of the lines begins; a share only once there are enough apps.
  const begun = Math.max(0, quarters.findIndex((_, i) => lines.some((l) => l.lib[which][i] > 0)));
  const enough = share ? lastWhere(total, (n) => n < ENOUGH) + 1 : 0;
  const first = Math.min(Math.max(enough, quarters.findIndex((q) => q >= `${quarters[begun].slice(0, 4)}-01-01`) - 1, 0), last);
  const highlighted = lines.some((l) => l.lib.key === open) ? open : null;

  const wide = width >= 640;
  const right = wide ? Math.min(290, Math.max(90, ...lines.map((l) => l.lib.name.length * 6.9 + (share ? 58 : 44)))) : 40;
  const plot = Math.max(1, width - LEFT - right);
  const bottom = HEIGHT - FOOT;
  const t0 = time(quarters[first]);
  const x = (day: string) => LEFT + ((time(day) - t0) / Math.max(1, time(quarters[last]) - t0)) * plot;
  const range = quarters.map((_, i) => i).slice(first);
  const max = Math.max(share ? 10 : 4, ...lines.flatMap((l) => range.map((i) => value(l.lib, i))));
  const y = (n: number) => bottom - (n / max) * (bottom - TOP);

  // A label for each year that has room, with the number of apps there were.
  const years: { i: number; label: string }[] = [];
  for (const i of range) {
    if (i === last) continue;
    const label = quarters[i].endsWith("12-31") ? String(Number(quarters[i].slice(0, 4)) + 1) : i === first && share ? month(quarters[i], true) : "";
    if (label && x(quarters[i]) - (years.length ? x(quarters[end(years).i]) : -99) >= 58 && x(quarters[last]) - x(quarters[i]) >= 58) years.push({ i, label });
  }

  // The names at the ends of the lines, moved apart where they would cover each other.
  const ends = lines.map((l) => ({ ...l, y: y(value(l.lib, last)), at: 0, letter: "" })).sort((a, b) => a.y - b.y);
  const GAP = 19;
  ends.forEach((e, i) => {
    e.at = Math.max(e.y, i ? ends[i - 1].at + GAP : TOP);
    e.letter = LETTERS[i];
  });
  for (let i = ends.length - 1; i >= 0; i--) ends[i].at = Math.min(ends[i].at, i === ends.length - 1 ? bottom : ends[i + 1].at - GAP);

  const show = (n: number) => (share ? `${Math.round(n)}%` : String(n));
  const when = (i: number) => (i === last ? "Today" : `End of ${month(quarters[i])}`);
  const inOrder = (i: number) => [...lines].sort((a, b) => b.lib[which][i] - a.lib[which][i] || a.lib.name.localeCompare(b.lib.name));
  const read = (l: Library, i: number) => (share ? `${show(value(l, i))}, ${l[which][i]} ${l[which][i] === 1 ? "app" : "apps"}` : `${l[which][i]}`);

  function point(e: PointerEvent<HTMLDivElement>) {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setAt(range.reduce((best, i) => (Math.abs(x(quarters[i]) - px) < Math.abs(x(quarters[best]) - px) ? i : best), last));
  }
  function key(e: KeyboardEvent) {
    const now = at ?? last;
    const to = { ArrowLeft: now - 1, ArrowDown: now - 1, ArrowRight: now + 1, ArrowUp: now + 1, PageDown: now - 4, PageUp: now + 4, Home: first, End: last }[e.key];
    if (e.key === "Escape") setAt(null);
    if (to === undefined) return;
    e.preventDefault();
    setAt(Math.min(last, Math.max(first, to)));
  }

  const now = at === null ? null : Math.max(first, at);
  const atX = now === null ? 0 : x(quarters[now]);
  const stroke = (l: Line) => (highlighted && l.lib.key !== highlighted ? "hsl(var(--muted-foreground) / 0.35)" : l.color);
  // A line begins at the last quarter before the library was first used.
  const begins = (l: Library) => Math.max(first, range.findIndex((i) => l[which][i] > 0) + first - 1);
  // The highlighted line is drawn last, over the others.
  const drawn = [...lines].sort((a, b) => Number(a.lib.key === highlighted) - Number(b.lib.key === highlighted));

  return (
    <div>
      <div ref={ref} className="relative" style={{ height: HEIGHT }}>
        {width > 0 && (
          <>
            <svg width={width} height={HEIGHT} className="block overflow-visible text-xs" aria-hidden="true">
              {steps(max).map((n) => (
                <g key={n}>
                  <line x1={LEFT} x2={LEFT + plot} y1={y(n)} y2={y(n)} className="stroke-border" />
                  <text x={LEFT - 8} y={y(n)} dy="0.35em" textAnchor="end" className="fill-muted-foreground tabular-nums">
                    {n}
                    {share && "%"}
                  </text>
                </g>
              ))}
              {[...years, { i: last, label: "Today" }].map(({ i, label }) => (
                <g key={i} className="fill-muted-foreground">
                  <line x1={x(quarters[i])} x2={x(quarters[i])} y1={bottom} y2={bottom + 5} className="stroke-border" />
                  <text x={x(quarters[i])} y={bottom + 19} textAnchor="middle" className="tabular-nums">
                    {label}
                  </text>
                  <text x={x(quarters[i])} y={bottom + 35} textAnchor="middle" className="tabular-nums" opacity={0.8}>
                    {total[i]} {total[i] === 1 ? "app" : "apps"}
                  </text>
                </g>
              ))}
              {now !== null && <line x1={atX} x2={atX} y1={TOP} y2={bottom} className="stroke-muted-foreground" />}
              {drawn.map((l) => (
                <polyline
                  key={l.lib.key}
                  points={range.slice(begins(l.lib) - first).map((i) => `${x(quarters[i])},${y(value(l.lib, i))}`).join(" ")}
                  fill="none"
                  strokeWidth={l.lib.key === highlighted ? 3 : 2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  style={{ stroke: stroke(l) }}
                />
              ))}
              {now !== null &&
                drawn.filter((l) => now >= begins(l.lib)).map((l) => <circle key={l.lib.key} cx={atX} cy={y(value(l.lib, now))} r={4} strokeWidth={2} className="stroke-background" style={{ fill: stroke(l) }} />)}
              {ends.map((e) => {
                const from = LEFT + plot;
                const quiet = highlighted && e.lib.key !== highlighted;
                return (
                  <g key={e.lib.key} onClick={() => onOpen(e.lib.key)} className="cursor-pointer">
                    <polyline points={`${from + 5},${e.y} ${from + 14},${e.at}`} fill="none" strokeWidth={1.5} style={{ stroke: stroke(e) }} />
                    <circle cx={from} cy={e.y} r={4} strokeWidth={2} className="stroke-background" style={{ fill: stroke(e) }} />
                    <rect x={from + 14} y={e.at - 9} width={right - 14} height={18} fill="transparent" />
                    <text x={from + 19} y={e.at} dy="0.35em" className={cn("text-[13px]", quiet ? "fill-muted-foreground" : "fill-foreground")}>
                      <tspan className="font-semibold tabular-nums">{wide ? show(value(e.lib, last)) : e.letter}</tspan>
                      {wide && <tspan dx={6}>{e.lib.name}</tspan>}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div
              role="slider"
              tabIndex={0}
              aria-label="Point in time"
              aria-valuemin={first}
              aria-valuemax={last}
              aria-valuenow={now ?? last}
              aria-valuetext={`${when(now ?? last)}, ${total[now ?? last]} apps. ${inOrder(now ?? last).map((l) => `${l.lib.name}: ${read(l.lib, now ?? last)}`).join("; ")}`}
              onKeyDown={key}
              onFocus={(e) => e.currentTarget.matches(":focus-visible") && setAt((i) => i ?? last)}
              onBlur={() => setAt(null)}
              onPointerDown={point}
              onPointerMove={point}
              onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
              className="absolute left-0 top-0 cursor-crosshair rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{ width: LEFT + plot + 8, height: bottom, touchAction: "pan-y" }}
            />
            {now !== null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 z-10 w-max rounded-lg border border-border bg-background px-3 py-2 text-sm shadow-md"
                style={{ maxWidth: 330, ...(atX > width / 2 ? { right: width - atX + 12 } : { left: atX + 12 }) }}
              >
                <p className="mb-1.5 text-muted-foreground">
                  {when(now)}, {total[now]} apps
                </p>
                {inOrder(now).map((l) => (
                  <p key={l.lib.key} className="flex items-baseline gap-2 py-0.5">
                    <span className="h-0.5 w-3 shrink-0 self-center rounded-full" style={{ backgroundColor: l.color }} />
                    <span className="min-w-5 shrink-0 text-right font-semibold tabular-nums">{show(value(l.lib, now))}</span>
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {wide ? l.lib.name : ends.find((e) => e.lib === l.lib)?.letter}
                      {share && <span className="text-muted-foreground"> ({l.lib[which][now]})</span>}
                    </span>
                  </p>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      {width > 0 && !wide && (
        <ul className="mt-3 space-y-1.5 text-sm">
          {ends.map((e) => (
            <li key={e.lib.key} className="flex items-baseline gap-2">
              <span className="h-0.5 w-3 shrink-0 self-center rounded-full" style={{ backgroundColor: e.color }} />
              <span className="w-3 shrink-0 font-semibold">{e.letter}</span>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{e.lib.name}</span>
              <span className="tabular-nums">{show(value(e.lib, last))}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="sr-only">
        <table>
          <caption>{share ? "Share of the apps" : "Number of apps"} that name each library, at the end of each quarter</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">All apps</th>
              {lines.map((l) => (
                <th key={l.lib.key} scope="col">
                  {l.lib.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {range.map((i) => (
              <tr key={i}>
                <th scope="row">{when(i)}</th>
                <td>{total[i]}</td>
                {lines.map((l) => (
                  <td key={l.lib.key}>{read(l.lib, i)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
