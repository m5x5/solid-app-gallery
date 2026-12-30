import { Fragment, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronDown, ExternalLink } from "lucide-react";
import { AppIcon } from "@/components/AppIcon";
import { HistoryChart, type Line } from "@/components/HistoryChart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { App } from "@/lib/apps";
import { PAGE, SOLID, type Registry } from "@/lib/technology";
import { everPopular, finding, month, mostUsed, useTechnologyHistory, wentTo, type Change, type Counts, type History, type Library, type Reason } from "@/lib/technology-history";
import { cn } from "@/lib/utils";
import "@/components/technology-history.css";

// Which libraries the apps took up and dropped over the years.

const LINES = 6;
const FIRST = 20;
const color = (slot: number) => `var(--line-${slot + 1})`;
const count = (n: number) => `${n} ${n === 1 ? "app" : "apps"}`;

function Toggle({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm">
      <Switch checked={on} onCheckedChange={onChange} />
      {children}
    </label>
  );
}

/** All years in the width of a word; every row has the same scale. */
function Spark({ n, max, stroke }: { n: number[]; max: number; stroke?: string }) {
  const begun = Math.max(0, n.findIndex((v) => v > 0) - 1);
  const points = n.map((v, i) => `${(i / Math.max(1, n.length - 1)) * 100},${23 - (v / Math.max(1, max)) * 21}`).slice(begun).join(" ");
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="block h-6 w-full text-muted-foreground" aria-hidden="true">
      <polyline points={points} fill="none" vectorEffect="non-scaling-stroke" strokeWidth={1.5} strokeLinejoin="round" style={{ stroke: stroke ?? "currentColor" }} />
    </svg>
  );
}

function CommitLink({ change, what }: { change: Change; what: string }) {
  return (
    <a
      href={change.url}
      target="_blank"
      rel="noreferrer"
      aria-label={`${month(change.day)}: ${what}`}
      title={change.day}
      className="whitespace-nowrap rounded-sm underline decoration-border underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      {month(change.day, true)}
    </a>
  );
}

const OPENING: Record<Reason["kind"], (person: string) => string> = {
  said: (person) => `${person} says`,
  shown: () => "Seen in the change:",
  context: () => "In general:",
  saw: () => "No reason given, but",
};

const LINK = "rounded-sm underline decoration-border underline-offset-4 outline-none hover:text-foreground hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring";
const source = (r: Reason) => r.source[0].toUpperCase() + r.source.slice(1) + (r.room ? ` ${r.room}` : "");

/** Why, and where that can be read. The opening words tell a reason somebody gave from what the change shows. */
function Why({ change, what }: { change: Change; what?: string }) {
  const r = change.reason!;
  // Often it was said at another time than the change was made.
  const when = r.room ? `, ${Number(r.day.slice(8))} ${month(r.day)}` : r.day.slice(0, 7) !== change.day.slice(0, 7) ? `, ${month(r.day, true)}` : "";
  return (
    <p className="[overflow-wrap:anywhere]">
      {what && `${what}. `}
      {OPENING[r.kind](r.person)} {r.sentence}{" "}
      <a
        href={r.url}
        target="_blank"
        rel="noreferrer"
        className={LINK}
      >
        {source(r) + when}
      </a>
    </p>
  );
}

/** Which apps took a library up, and which dropped it, with the commits. */
function Uses({ lib, history, onChart }: { lib: Library; history: History; onChart: () => void }) {
  const last = history.quarters.length - 1;
  const today = lib.all[last];
  const quiet = today - lib.active[last];
  const uses = [...lib.uses].sort((a, b) => a.from.day.localeCompare(b.from.day) || a.app.name.localeCompare(b.app.name));
  const next = wentTo(lib, history.libraries.filter((l) => SOLID.test(l.name)));
  const yearAgo = history.quarters[last - 4] ?? "";
  const [registry, name] = [lib.key.slice(0, lib.key.indexOf(":")) as Registry, lib.key.slice(lib.key.indexOf(":") + 1)];
  return (
    <div className="pb-8 pl-2 pr-2 pt-2 sm:pl-12 text-sm">
      <p className="text-muted-foreground">
        {today === 0 ? "No app names it today." : `${count(today)} ${today === 1 ? "names" : "name"} it today.`}
        {quiet > 0 && ` Nobody has worked on ${quiet < today ? `${quiet} of them` : today === 1 ? "it" : "any of them"} for a year.`}
        {next && ` ${next}`}
      </p>
      <table className="mt-3 w-full max-w-2xl text-left">
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className="py-1.5 pr-4 font-normal">App</th>
            <th scope="col" className="w-[6.5rem] py-1.5 pr-4 font-normal sm:w-44">Took it up</th>
            <th scope="col" className="w-[6.5rem] py-1.5 font-normal sm:w-56">Dropped it</th>
          </tr>
        </thead>
        <tbody>
          {uses.map((u) => {
            const worked = history.worked.get(u.app.id) ?? "";
            return (
              <Fragment key={u.app.id + u.from.day}>
                <tr className="align-top">
                  <td className="py-1.5 pr-4">
                    <Link
                      to={`/app/${encodeURIComponent(u.app.id)}?tab=technology`}
                      className="inline-flex items-center gap-2 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <AppIcon app={u.app} size={20} rounded="rounded-full" />
                      <span className="break-words">{u.app.name}</span>
                    </Link>
                  </td>
                  <td className="py-1.5 pr-4">
                    <CommitLink change={u.from} what={`${u.app.name} took up ${lib.name}`} />
                    {u.sinceStart && <span className="text-muted-foreground"> at its start</span>}
                  </td>
                  <td className="py-1.5">
                    {u.to ? (
                      <>
                        <CommitLink change={u.to} what={`${u.app.name} dropped ${lib.name}`} />
                        {u.to.development && <span className="text-muted-foreground"> only for development since</span>}
                      </>
                    ) : (
                      <span className="text-muted-foreground">{worked < yearAgo ? `No, but no work since ${month(worked, true)}` : "No"}</span>
                    )}
                  </td>
                </tr>
                {(u.from.reason || u.to?.reason) && (
                  <tr>
                    <td colSpan={3} className="max-w-prose space-y-1 pb-4 pl-7 leading-relaxed text-muted-foreground">
                      {u.from.reason && <Why change={u.from} what={u.to && "Took it up"} />}
                      {u.to?.reason && <Why change={u.to} what="Dropped it" />}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-muted-foreground">
        <button type="button" onClick={onChart} className="rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          See it in the chart
        </button>
        <a href={PAGE[registry](name)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          About {lib.name}
          <ExternalLink aria-hidden="true" className="size-3.5" />
        </a>
      </p>
    </div>
  );
}

export function TechnologyHistory({ list, params, set }: { list: App[]; params: URLSearchParams; set: (name: string, value: string | null) => void }) {
  const { history, failed } = useTechnologyHistory(list);
  const [find, setFind] = useState("");
  const [more, setMore] = useState(false);
  const chart = useRef<HTMLElement>(null);
  const everything = params.has("all");
  const share = params.has("share");
  // An app nobody works on any more keeps its libraries for ever; without these, a library can also be seen to fade.
  const which: keyof Counts = params.has("quiet") ? "all" : "active";
  const open = params.get("open");
  const chosen = params.get("lines");

  const libs = useMemo(() => history?.libraries.filter((l) => everything || SOLID.test(l.name)) ?? [], [history, everything]);
  // Each line keeps its place, and so its colour, whatever else is added or removed.
  const slots = useMemo(() => {
    if (chosen !== null) return Array.from({ length: LINES }, (_, i) => chosen.split(",")[i] ?? "");
    const solid = everPopular(history?.libraries.filter((l) => SOLID.test(l.name)) ?? []).slice(0, LINES).map((l) => l.key);
    if (!everything) return solid;
    const all = everPopular(libs).slice(0, LINES).map((l) => l.key);
    const added = all.filter((k) => !solid.includes(k));
    return solid.map((k) => (all.includes(k) ? k : added.shift()!));
  }, [chosen, history, libs, everything]);

  if (failed) return <p className="text-sm text-muted-foreground">The history could not be loaded. Reload the page to try again.</p>;
  if (!history) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const last = history.quarters.length - 1;
  const byKey = new Map(history.libraries.map((l) => [l.key, l]));
  const lines: Line[] = slots.flatMap((k, i) => (byKey.has(k) ? { lib: byKey.get(k)!, color: color(i) } : []));
  // One that is only looked at joins the chosen lines in the colour of the text.
  if (open && byKey.has(open) && !slots.includes(open)) lines.push({ lib: byKey.get(open)!, color: "hsl(var(--foreground))" });
  const full = slots.filter((k) => byKey.has(k)).length >= LINES;

  function toggle(key: string) {
    const next = Array.from({ length: LINES }, (_, i) => (byKey.has(slots[i]) ? slots[i] : ""));
    const at = next.indexOf(key);
    if (at >= 0) next[at] = "";
    else if (next.includes("")) next[next.indexOf("")] = key;
    set("lines", next.join(","));
  }

  const q = find.trim().toLowerCase();
  const found = libs.filter((l) => l.name.toLowerCase().includes(q)).sort(mostUsed(which));
  const shown = more || q ? found : found.filter((l, i) => i < FIRST || l.key === open || slots.includes(l.key));
  const max = Math.max(1, ...libs.flatMap((l) => l[which]));
  const begun = Math.max(0, history.quarters.findIndex((_, i) => libs.some((l) => l[which][i] > 0)));
  const [lead, ...rest] = finding(history, libs, which);
  const columns = "grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[17rem_1fr_3rem_6rem_1rem]";

  return (
    <>
      {lead && (
        <div className="max-w-4xl">
          <p className="text-lg font-medium leading-snug [overflow-wrap:anywhere]">{lead.text}</p>
          {rest.length > 0 && (
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
              {rest.map(({ text, about }) => (
                <Fragment key={text}>
                  {text}{" "}
                  {about && (
                    <>
                      {about.sentence[0].toUpperCase() + about.sentence.slice(1)}{" "}
                      <a href={about.url} target="_blank" rel="noreferrer" className={LINK}>
                        {source(about)}
                      </a>{" "}
                    </>
                  )}
                </Fragment>
              ))}
            </p>
          )}
        </div>
      )}
      <div className="mb-6 mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Toggle on={everything} onChange={(on) => (setMore(false), set("all", on ? "1" : null))}>Show all, not only for Solid</Toggle>
        <Toggle on={which === "all"} onChange={(on) => set("quiet", on ? "1" : null)}>Also apps nobody works on any more</Toggle>
        <Toggle on={share} onChange={(on) => set("share", on ? "1" : null)}>As a share of the apps</Toggle>
      </div>

      <section ref={chart} aria-label="Chart" className="scroll-mt-20">
        <p className="mb-3 text-sm text-muted-foreground">
          {share ? "Share" : "Number"} of apps {which === "active" ? "still worked on at the time " : ""}that name each library
          {share && ", from the time there were 10 apps"}
        </p>
        {lines.length ? (
          <HistoryChart history={history} lines={lines} which={which} share={share} open={open} onOpen={(k) => set("open", k === open ? null : k)} />
        ) : (
          <p className="py-16 text-sm text-muted-foreground">Choose a library below to see its line.</p>
        )}
      </section>

      <section className="mt-12">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <h2 className="text-lg font-semibold">{everything ? "All libraries" : "Libraries for Solid and linked data"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {full ? "The chart is full with 6 lines. Uncheck one to add another." : "Check up to 6 for the chart."} Select a name to see which apps use it.
            </p>
          </div>
          <Input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a library" aria-label="Find a library" className="max-w-xs" />
        </div>
        <div className={cn(columns, "hidden pb-1 pl-12 pr-2 text-sm text-muted-foreground sm:grid")} aria-hidden="true">
          <span>Library</span>
          <span>Since {history.quarters[begun].slice(0, 4)}</span>
          <span className="text-right">Today</span>
          <span className="text-right">Last 2 years</span>
        </div>
        <ul className="-mx-2 sm:mx-0">
          {shown.map((l) => {
            const slot = slots.indexOf(l.key);
            const isOpen = l.key === open;
            const n = l[which][last];
            const change = n - l[which][Math.max(0, last - 8)];
            const signed = change > 0 ? `+${change}` : change < 0 ? `−${-change}` : "0";
            return (
              <li key={l.key}>
                <div className="flex items-start">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={slot >= 0}
                    aria-label={`${l.name} in the chart`}
                    disabled={slot < 0 && full}
                    onClick={() => toggle(l.key)}
                    className="group flex size-10 shrink-0 items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span
                      className={cn("flex size-4 items-center justify-center rounded border text-background", slot < 0 && "border-muted-foreground/60 group-enabled:group-hover:border-foreground")}
                      style={slot >= 0 ? { backgroundColor: color(slot), borderColor: color(slot) } : undefined}
                    >
                      {slot >= 0 && <Check aria-hidden="true" className="size-3" strokeWidth={3} />}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-label={`${l.name}: ${count(n)} today, ${signed} in the last 2 years`}
                    onClick={() => set("open", isOpen ? null : l.key)}
                    className={cn(columns, "min-h-10 min-w-0 flex-1 rounded-lg px-2 py-2 text-left text-sm outline-none hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring", isOpen && "font-medium")}
                  >
                    <span className="min-w-0 [overflow-wrap:anywhere]">{l.name}</span>
                    <span className="order-3 max-w-[12rem] sm:order-none sm:max-w-none">
                      <Spark n={l[which].slice(begun)} max={max} stroke={slot >= 0 ? color(slot) : undefined} />
                    </span>
                    <span className="order-4 text-right tabular-nums sm:order-none">
                      {n}
                      <span className="sm:hidden"> {n === 1 ? "app" : "apps"}</span>
                    </span>
                    <span className={cn("hidden text-right tabular-nums sm:block", !change && "text-muted-foreground")}>{signed}</span>
                    <ChevronDown aria-hidden="true" className={cn("size-4 justify-self-end text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                  </button>
                </div>
                {isOpen && <Uses lib={l} history={history} onChart={() => chart.current?.scrollIntoView({ behavior: "smooth", block: "start" })} />}
              </li>
            );
          })}
        </ul>
        {!found.length && <p className="text-sm text-muted-foreground">Nothing matches “{find.trim()}”.</p>}
        {shown.length < found.length && (
          <Button variant="outline" className="mt-5" onClick={() => setMore(true)}>
            Show all {found.length}
          </Button>
        )}
      </section>
    </>
  );
}
