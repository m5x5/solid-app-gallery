import { useEffect, useId, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { AppIcon } from "@/components/AppIcon";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { App } from "@/lib/apps";
import { loadJourney, stepPath, useJourneyUrl, type AppJourney } from "@/lib/journeys";
import { cn } from "@/lib/utils";
import type { AppActions } from "./data";
import { stepsOfField, type Field, type FieldStep, type ShapesOf } from "./fields";
import { OpMark } from "./parts";
import { doorTo, screensOf, type Door } from "./screens";
import { wayTo, type WayTo } from "./way";

// From a field to the steps of the app that read or write it, and from there into the app itself.

const isRead = (method: string) => method === "GET" || method === "HEAD";
const verbs = (read: boolean, write: boolean) => [read && "reads", write && "writes"].filter(Boolean).join(" and ");
const count = (n: number) => `${n} ${n === 1 ? "step" : "steps"}`;

/** A step in the gallery's User journey tab, in a new tab. */
export const StepLink = ({ app, step, label, className }: { app: App; step: string; label: string; className?: string }) => (
  <a href={stepPath(app.id, step)} target="_blank" rel="noopener" className={cn("inline-block min-h-6 underline-offset-2 hover:underline focus-visible:outline-2", className)}>
    {label}{"\u00a0"}
    <ArrowUpRight className="inline h-3 w-3 align-baseline text-muted-foreground" aria-hidden="true" />
    <span className="sr-only"> (opens in a new tab)</span>
  </a>
);

export type FieldUse = { a: AppActions; field: Field };
/** The eye and the pencil of a field: a button when the steps are known, else only the icons. */
export function FieldSteps({ uses, shapes, word }: { uses: FieldUse[]; shapes: ShapesOf; word: string }) {
  const title = useId(), { read, write } = uses[0].field;
  const found = uses.map((u) => ({ ...u, steps: stepsOfField(u.field, u.a, shapes) })).filter((u) => u.steps.length);
  const marks = (
    <>
      {read && <OpMark op="read" />}
      {write && <OpMark op="write" />}
    </>
  );
  if (!found.length) return marks;
  const names = found.map((u) => u.a.app.name).join(", ");
  const total = found.reduce((n, u) => n + u.steps.length, 0);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={found.length > 1 ? `Steps that use ${word}: ${names}` : `${names} ${verbs(read, write)} ${word} in ${count(total)}`}
          title={`Show ${count(total)}`}
          className="-my-0.5 inline-flex h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-secondary px-[5px] hover:bg-accent hover:ring-1 hover:ring-border focus-visible:outline-2 focus-visible:outline-offset-1"
        >
          {marks}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-labelledby={title} className="flex max-h-[min(28rem,var(--radix-popover-content-available-height))] flex-col gap-3 pb-0">
        <div className="pr-7">
          <h2 id={title} className="font-semibold">{found.length > 1 ? word : `${word} in ${names}`}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {count(total)} {total === 1 ? "reads or writes" : "read or write"} the whole file with this field. Which fields a step uses is not recorded.
          </p>
        </div>
        <div className="-mx-4 min-h-0 space-y-5 overflow-y-auto px-4 pb-4" tabIndex={-1}>
          {found.map((u) => (
            <section key={u.a.app.id}>
              {found.length > 1 && (
                <h3 className="mb-1 flex items-center gap-2 text-sm font-medium">
                  <AppIcon app={u.a.app} size={20} rounded="rounded" /> {u.a.app.name}
                </h3>
              )}
              <AppSteps app={u.a.app} steps={u.steps} />
            </section>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** undefined while loading, null when it can't be read: then only the start of the app is known. */
function useJourney(app: App): AppJourney | null | undefined {
  const url = useJourneyUrl(app.id), [journey, setJourney] = useState<AppJourney | null>();
  useEffect(() => {
    if (!url) return;
    let alive = true;
    loadJourney(url).then((j) => alive && setJourney(j), () => alive && setJourney(null));
    return () => {
      alive = false;
    };
  }, [url]);
  return journey;
}

function AppSteps({ app, steps }: { app: App; steps: FieldStep[] }) {
  const journey = useJourney(app);
  return (
    <ul className="divide-y divide-border/60">
      {steps.map((s) => {
        const way = journey ? wayTo(journey.graph, s.step, screensOf(s.step)) : undefined;
        const door = doorTo(app, s.step, way ? way.from : screensOf(s.step).find((x) => x === s.step));
        const read = s.does.some((d) => isRead(d.method)), write = s.does.some((d) => !isRead(d.method));
        return (
          <li key={`${s.step} ${s.label}`} className="flex gap-3 py-3 first:pt-0">
            {s.picture ? (
              <img src={s.picture} alt="" loading="lazy" className="h-16 w-20 shrink-0 rounded-md border border-border bg-muted object-cover object-top" />
            ) : (
              <span className="flex h-16 w-20 shrink-0 items-center justify-center rounded-md bg-muted text-center text-xs text-muted-foreground">No picture</span>
            )}
            <div className="min-w-0 flex-1 text-sm">
              <StepLink app={app} step={s.step} label={s.label} className="[overflow-wrap:anywhere]" />
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {read && <OpMark op="read" />}
                {write && <OpMark op="write" />}
                <span aria-hidden="true">{verbs(read, write)}{s.does.every((d) => d.maybe) && ", or another file in the same place"}</span>
              </p>
              {door && <Into door={door} way={way} ownPod={s.does.some((d) => d.at.startsWith("{pod}"))} loading={journey === undefined} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const OPENS: Record<Door["to"], string> = { exact: "Opens this screen", page: "Opens the page of this step", start: "Opens the start page", older: "Opens an older version, without this step", about: "" };
function Into({ door, way, ownPod, loading }: { door: Door; way?: WayTo; ownPod: boolean; loading: boolean }) {
  // The same thing twice in a row ("Scroll down") is said once.
  const clicks = (way?.clicks ?? []).filter((c, i, all) => c !== all[i - 1]);
  // Without signing in no app reaches your own pod, even if the screen itself opens.
  const login = (ownPod || way?.login) && !clicks.includes("Sign in");
  return (
    <div className="mt-2 space-y-1">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <Button asChild size="sm" variant="secondary">
          <a href={door.url} target="_blank" rel="noopener noreferrer">
            {door.label} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </Button>
        <span className="text-xs text-muted-foreground">
          {OPENS[door.to]}
          {login && `${OPENS[door.to] && ". "}Needs a login`}
        </span>
      </div>
      {loading && <p className="text-xs leading-5 text-muted-foreground">Loading the way there…</p>}
      {clicks.length > 0 && (
        <p className="text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]">
          <span className="font-medium text-foreground">{door.to === "about" || door.to === "older" ? "In the app: " : "Then: "}</span>
          {clicks.join(" → ")}
        </p>
      )}
      {way?.when && <p className="text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]">Only seen when: {way.when}</p>}
    </div>
  );
}
