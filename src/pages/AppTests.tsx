import { useEffect, useRef, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Check as Tick, ChevronDown, Loader2, Minus, X } from "lucide-react";
import { AppIcon } from "@/components/AppIcon";
import { Experimental } from "@/components/Experimental";
import { CHECKS, useAppTests, type AppTest, type AppTests as Tests, type Outcome, type PairTest, type State } from "@/lib/app-tests";
import { useHead } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { inGallery } from "./Basics";

// What a test program found when it used every app like a person would, and how far it is.

const link = "rounded-sm underline decoration-border underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring";
const date = (iso: string) => new Date(iso).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
const STATES: { state: State; label: string; fill: string }[] = [
  { state: "passed", label: "Everything worked", fill: "bg-brand" },
  { state: "failed", label: "Something didn’t work", fill: "bg-foreground/60" },
  { state: "cannot", label: "Can’t be tested", fill: "bg-foreground/20" },
  { state: "waiting", label: "Still to do", fill: "border border-foreground/40" },
];
const SAID: Record<Outcome, string> = { passed: "worked", failed: "didn’t work", "not reached": "not reached", none: "not part of the test" };

/** Also readable without colour. */
function Mark({ outcome, className }: { outcome: Outcome; className?: string }) {
  const Icon = outcome === "passed" ? Tick : outcome === "failed" ? X : Minus;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
        outcome === "passed" ? "bg-brand text-white" : outcome === "failed" ? "bg-foreground text-background" : "text-muted-foreground/60",
        className
      )}
    >
      <Icon className="h-3 w-3" strokeWidth={3} />
    </span>
  );
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-14">
      <h2 id={id} className="scroll-mt-24 text-lg font-semibold">
        {title}
      </h2>
      {intro && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{intro}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Progress({ apps }: { apps: AppTest[] }) {
  const parts = STATES.map((s) => ({ ...s, n: apps.filter((a) => a.state === s.state).length }));
  const waiting = parts.find((p) => p.state === "waiting")!.n, running = apps.filter((a) => a.running);
  const last = apps.map((a) => a.at ?? "").sort().pop();
  return (
    <div className="mt-8">
      <p className="text-3xl font-bold tabular-nums tracking-tight">
        {apps.length - waiting} <span className="text-lg font-medium text-muted-foreground">of {apps.length} apps looked at</span>
      </p>
      <div className="mt-3 flex h-3 max-w-3xl gap-0.5" aria-hidden="true">
        {parts.map((p) => p.n > 0 && <span key={p.state} className={cn("block min-w-1 rounded-[3px] transition-[flex-grow] duration-500", p.fill)} style={{ flexGrow: p.n, flexBasis: 0 }} />)}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
        {parts.map((p) => (p.n > 0 || p.state !== "waiting") && (
          <li key={p.state} className="flex items-center gap-2">
            <span aria-hidden="true" className={cn("h-3 w-3 rounded-[3px]", p.fill)} />
            <span className="font-medium tabular-nums">{p.n}</span> <span className="text-muted-foreground">{p.label}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex min-h-5 items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
        {running.length > 0 ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Testing now: {running.map((a) => a.name).join(", ")}
          </>
        ) : (
          last && `Last test on ${date(last)}`
        )}
      </p>
    </div>
  );
}

/** How many apps get past each question. */
function Funnel({ apps }: { apps: AppTest[] }) {
  const tested = apps.filter((a) => a.checks);
  return (
    <ul className="max-w-3xl space-y-3">
      {CHECKS.map((c) => {
        const asked = tested.filter((a) => !["none", "not reached"].includes(a.checks![c.id])), n = asked.filter((a) => a.checks![c.id] === "passed").length;
        return (
          <li key={c.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[17rem_1fr_5rem]">
            <span>{c.ask}</span>
            <span className="order-last col-span-2 h-3 rounded-[3px] bg-foreground/10 sm:order-none sm:col-span-1" aria-hidden="true">
              <span className="block h-3 rounded-[3px] bg-brand" style={{ width: `${asked.length ? (n / asked.length) * 100 : 0}%` }} />
            </span>
            <span className="text-right tabular-nums">
              {n} <span className="text-muted-foreground">of {asked.length}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const GRID = "grid-cols-[minmax(0,1fr)_auto_1rem] md:grid-cols-[minmax(0,1fr)_repeat(4,6.5rem)_1rem]";

function AppRow({ app, open, onOpen }: { app: AppTest; open: boolean; onOpen: () => void }) {
  const ref = useRef<HTMLLIElement>(null), known = inGallery({ name: app.name, url: app.url });
  useEffect(() => {
    const top = ref.current?.getBoundingClientRect().top;
    if (open && top !== undefined && (top < 80 || top > window.innerHeight * 0.85)) ref.current!.scrollIntoView({ block: "start" });
  }, [open]);
  const outcome = (id: (typeof CHECKS)[number]["id"]): Outcome => app.checks?.[id] ?? "not reached";
  const said = app.state === "cannot" ? "Can’t be tested" : app.state === "waiting" ? "Still to do" : CHECKS.map((c) => `${c.short}: ${SAID[outcome(c.id)]}`).join(", ");
  return (
    <li ref={ref} className="scroll-mt-20">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${app.name}. ${said}`}
        disabled={app.state === "waiting"}
        onClick={onOpen}
        className={cn("grid w-full items-center gap-x-3 rounded-lg px-2 py-2.5 text-left text-sm outline-none hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none", GRID)}
      >
        <span className="flex min-w-0 items-center gap-3">
          {known ? <AppIcon app={known} size={28} rounded="rounded-lg" /> : <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-xs font-medium">{app.name[0]}</span>}
          <span className="min-w-0">
            <span className="block truncate font-medium">{app.name}</span>
            {app.does && <span className="block truncate text-xs text-muted-foreground">{app.does}</span>}
          </span>
        </span>
        {app.checks ? (
          <span className="flex gap-1.5 md:contents">
            {CHECKS.map((c) => (
              <span key={c.id} className="flex md:justify-center">
                <Mark outcome={outcome(c.id)} />
              </span>
            ))}
          </span>
        ) : (
          <span className="text-muted-foreground md:col-span-4 md:text-center">{app.running ? "Testing now" : app.state === "cannot" ? "Can’t be tested" : "Still to do"}</span>
        )}
        {app.running ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-muted-foreground" /> : app.state !== "waiting" && <ChevronDown aria-hidden="true" className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} />}
      </button>
      {open && <Detail app={app} page={known && `/app/${encodeURIComponent(known.id)}`} />}
    </li>
  );
}

function Detail({ app, page }: { app: AppTest; page?: string }) {
  return (
    <div className="px-2 pb-10 pt-2 text-sm md:pl-12">
      <div className="max-w-2xl space-y-2">
        {app.insight && !app.reason && <p>{app.insight}</p>}
        {app.reason && <p>{app.reason}</p>}
        {app.failed && (
          <p>
            <span className="font-medium">Stopped at “{app.failed.label}”.</span> This should have appeared, but didn’t: {app.failed.expected}.
          </p>
        )}
      </div>
      {app.steps && (
        <ol className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
          {CHECKS.map((c) => {
            const steps = app.steps!.filter((s) => s.check === c.id), bad = steps.findIndex((s) => !s.ok);
            if (!steps.length) return null;
            return (
              <li key={c.id}>
                <h3 className="flex items-center gap-2 font-medium">
                  <Mark outcome={app.checks![c.id]} /> {c.short}
                </h3>
                <ol className="mt-2 space-y-1 text-muted-foreground">
                  {steps.map((s, i) => (
                    <li key={i} className={cn("flex gap-2", app.checks![c.id] === "failed" && i === bad && "font-medium text-foreground", (app.checks![c.id] === "not reached" || (bad >= 0 && i > bad)) && "opacity-60")}>
                      <span className="w-4 shrink-0 text-right tabular-nums">{i + 1}</span> <span className="min-w-0 [overflow-wrap:anywhere]">{s.label}</span>
                    </li>
                  ))}
                </ol>
              </li>
            );
          })}
        </ol>
      )}
      <p className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-muted-foreground">
        {app.at && <span>{date(app.at)}{app.seconds ? `, took ${app.seconds} seconds` : ""}</span>}
        {page && <Link to={page} className={link}>{app.name} in the gallery</Link>}
      </p>
    </div>
  );
}

function Pair({ pair }: { pair: PairTest }) {
  return (
    <li className="flex gap-3 py-3 text-sm">
      <Mark outcome={pair.state === "passed" ? "passed" : "failed"} className="mt-0.5" />
      <div className="max-w-2xl">
        <p className="flex flex-wrap items-center gap-1.5 font-medium">
          {pair.from} <ArrowRight className="h-3.5 w-3.5" aria-label="to" /> {pair.to} <span className="font-normal text-muted-foreground">{pair.does}</span>
        </p>
        <p className="mt-0.5">{pair.text}</p>
      </div>
    </li>
  );
}

function Results({ data }: { data: Tests }) {
  const [params, setParams] = useSearchParams();
  const shown = STATES.find((s) => s.state === params.get("show"))?.state, open = params.get("app");
  const set = (key: string, value: string | null) =>
    setParams((p) => { const next = new URLSearchParams(p); if (value) next.set(key, value); else next.delete(key); return next; }, { replace: true, preventScrollReset: true });
  const order: State[] = ["failed", "passed", "cannot", "waiting"];
  const list = data.apps.filter((a) => !shown || a.state === shown).sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || a.name.localeCompare(b.name));
  return (
    <>
      <Progress apps={data.apps} />
      <Section id="questions" title="How far apps get" intro="The same four questions for every app. Each one is only asked if the one before went well.">
        <Funnel apps={data.apps} />
      </Section>
      {data.findings.length > 0 && (
        <Section id="learned" title="What we learned">
          <ul className="grid gap-x-10 gap-y-7 md:grid-cols-2">
            {data.findings.map((f) => (
              <li key={f.title} className="max-w-xl text-sm">
                <h3 className="text-base font-medium">{f.title}</h3>
                <p className="mt-1 leading-relaxed text-muted-foreground">{f.text}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section id="apps" title="App by app">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-3 md:mx-0 md:flex-wrap md:px-0">
          {[{ state: undefined, label: "All" }, ...STATES].map((s) => {
            const n = s.state ? data.apps.filter((a) => a.state === s.state).length : data.apps.length;
            return n > 0 && (
              <button key={s.label} type="button" aria-pressed={shown === s.state} onClick={() => set("show", s.state ?? null)} className={cn("h-8 shrink-0 rounded-full px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", shown === s.state ? "bg-primary text-primary-foreground" : "bg-secondary hover:bg-accent")}>
                {s.label} <span className="tabular-nums opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        <div aria-hidden="true" className={cn("hidden gap-x-3 px-2 pb-1 text-center text-xs text-muted-foreground md:grid", GRID)}>
          <span />
          {CHECKS.map((c) => <span key={c.id}>{c.short}</span>)}
          <span />
        </div>
        <ul className="divide-y divide-border">
          {list.map((a) => <AppRow key={a.slug} app={a} open={open === a.slug} onOpen={() => set("app", open === a.slug ? null : a.slug)} />)}
        </ul>
      </Section>
      {data.pairs.length > 0 && (
        <Section id="pairs" title="Two apps, one pod" intro={<>Something made in one app and used in another. More pairs, tried by hand, are in <Link to="/basics" className={link}>What Solid apps can really do</Link>.</>}>
          <ul className="divide-y divide-border">{data.pairs.map((p) => <Pair key={p.from + p.to + p.does} pair={p} />)}</ul>
        </Section>
      )}
    </>
  );
}

export function AppTests() {
  useHead({ title: "App tests", description: "A test program uses every Solid app like a person would and checks whether it works.", path: "/tests" });
  const data = useAppTests();
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-10 md:px-8">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-2xl font-bold">App tests</h1>
        <Experimental />
      </div>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        A program uses every app like a person would: it opens the app, signs in with a new, empty pod, makes one thing and looks for it on a second device. It runs with{" "}
        <a href="https://github.com/openuji/journey-mesh" target="_blank" rel="noreferrer" className={cn(link, "text-foreground")}>Journey Mesh</a>.
      </p>
      {data === undefined && <Loader2 className="mx-auto mt-16 h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />}
      {data === null && <p className="mt-10 text-sm text-muted-foreground">The results could not be loaded. Reload the page to try again.</p>}
      {data && <Results data={data} />}
    </div>
  );
}
