import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { AppIcon } from "@/components/AppIcon";
import { Button } from "@/components/ui/button";
import { apps, needsContribution, participation, type App } from "@/lib/apps";
import { ANSWER, COUNTED, HOW, useBasics, withAnswer, type Answer, type BasicsFile, type Given, type Link as Source, type Provider, type Question, type SignUp, type TestedApp } from "@/lib/basics";
import { useHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

// How many apps offer Solid's basic abilities, with every app, answer and source.

const REPORT = "https://github.com/m5x5/solid-app-gallery/issues/new";
const link = "rounded-sm underline decoration-border underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring";
const row = "w-full rounded-lg px-2 text-left text-sm outline-none hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring";
const FILL: Record<(typeof COUNTED)[number], string> = {
  yes: "bg-brand",
  partly: "bg-[#ac92ff]", // the brand colour, lighter; reads well on white and on black
  no: "bg-foreground/40",
  unknown: "border border-foreground/40",
};

const date = (iso: string) => new Date(iso).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const address = (url = "") => url.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");

/** The same app in the gallery, if it is there. */
export function inGallery(app: Pick<TestedApp, "name" | "url">): App | undefined {
  const all = [...apps, ...participation, ...needsContribution];
  return (app.url && all.find((a) => address(a.landingPage) === address(app.url))) || all.find((a) => a.name.toLowerCase() === app.name.toLowerCase());
}

/** A sign per answer that also works without colour. */
function Sign({ answer, className }: { answer: Answer; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn("size-4 shrink-0", className)}>
      {answer === "yes" && (
        <>
          <circle cx="8" cy="8" r="7" className="fill-brand" />
          <path d="M5 8.3l2.1 2.1L11 6.2" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="stroke-white" />
        </>
      )}
      {answer === "partly" && (
        <>
          <circle cx="8" cy="8" r="6.25" fill="none" strokeWidth="1.5" className="stroke-brand" />
          <path d="M8 1.75a6.25 6.25 0 0 0 0 12.5z" className="fill-brand" />
        </>
      )}
      {answer === "no" && <circle cx="8" cy="8" r="6.25" fill="none" strokeWidth="1.5" className="stroke-foreground/50" />}
      {answer === "unknown" && (
        <text x="8" y="12.2" textAnchor="middle" fontSize="12" className="fill-muted-foreground">
          ?
        </text>
      )}
      {answer === "na" && <path d="M5.5 8h5" strokeWidth="1.2" className="stroke-muted-foreground/60" />}
    </svg>
  );
}

function Sources({ links }: { links?: Source[] }) {
  return links?.map(([label, url]) => (
    <Fragment key={url}>
      {" "}
      <a href={url} target="_blank" rel="noreferrer" className={cn(link, "[overflow-wrap:anywhere]")}>
        {label}
      </a>
    </Fragment>
  ));
}

/** The reason in one sentence, how we know, and where to look. */
function Reason({ given: [answer, text, how, links] }: { given: Given }) {
  if (answer === "unknown") return <p className="text-muted-foreground">We have no answer to give yet.</p>;
  return (
    <div className="min-w-0">
      <p>{text}</p>
      {(how || links) && (
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-muted-foreground">
          {how && HOW[how]}
          <Sources links={links} />
        </p>
      )}
    </div>
  );
}

/** Brings an entry into view when a link or the address opened it, not when it was selected where it is. */
function useInView<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    const { top } = el.getBoundingClientRect();
    if (top < 80 || top > window.innerHeight * 0.85) el.scrollIntoView({ block: "start" });
  }, [open]);
  return ref;
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-16">
      <h2 id={id} className="scroll-mt-24 text-lg font-semibold">
        {title}
      </h2>
      {intro && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{intro}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Opening({ data }: { data: BasicsFile }) {
  const n = (q: string, a: Answer = "yes") => withAnswer(data, q, a);
  const reads = n("other-apps-data");
  const general = reads.filter((a) => a.answers["shared-format"][0] === "na").length;
  const all = n("shared-format").filter((a) => a.answers.registers[0] === "yes" && reads.includes(a)).length;
  return (
    <p className="mt-3 max-w-2xl text-base leading-relaxed">
      Getting in usually works: {n("any-provider").length} of {data.apps.length} apps let you sign in with any provider, and in {n("works").length} we could do the app’s main job. Working together is much rarer. {reads.length} apps can show data that another app
      saved, and {general} of those are file managers or general viewers. Only {all} save in a shared format, tell other apps where the data is, and read what others saved.
    </p>
  );
}

// ---- The questions

const COLUMNS = "sm:grid-cols-[15rem_1fr_16rem_1rem] md:grid-cols-[19rem_1fr_17rem_1rem]";

function Legend() {
  return (
    <div className={cn("mb-2 grid gap-x-5 text-sm text-muted-foreground", COLUMNS)}>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 sm:col-start-3 sm:grid sm:grid-cols-4 sm:gap-x-0 sm:text-right" aria-label="Answers">
        {COUNTED.map((a) => (
          <li key={a} className="flex items-center gap-1.5 whitespace-nowrap sm:flex-col sm:items-end sm:justify-end sm:gap-1">
            <span aria-hidden="true" className={cn("h-3 w-3 rounded-[3px] sm:w-6", FILL[a])} />
            {a === "unknown" ? "Can’t say" : ANSWER[a]}
          </li>
        ))}
      </ul>
    </div>
  );
}

function QuestionRow({ q, data, open, onOpen }: { q: Question; data: BasicsFile; open: boolean; onOpen: (key: string | null) => void }) {
  const ref = useInView<HTMLLIElement>(open);
  const parts = COUNTED.map((a) => ({ a, n: withAnswer(data, q.id, a).length }));
  const of = parts.reduce((sum, p) => sum + p.n, 0);
  const said = parts.filter((p) => p.n).map((p) => `${p.n} ${ANSWER[p.a].toLowerCase()}`);
  return (
    <li ref={ref} className="scroll-mt-20">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${q.ask} Of ${count(of, "app")}: ${said.join(", ")}`}
          onClick={() => onOpen(open ? null : q.id)}
          className={cn(row, "grid grid-cols-[1fr_1rem] items-center gap-x-5 gap-y-2 py-2.5", COLUMNS)}
        >
          <span className="font-medium sm:font-normal">{q.ask}</span>
          <span className="order-last col-span-2 flex h-3 gap-0.5 sm:order-none sm:col-span-1">
            {parts.map(({ a, n }) => n > 0 && <span key={a} className={cn("block min-w-1 rounded-[3px]", FILL[a])} style={{ flexGrow: n, flexBasis: 0 }} />)}
          </span>
          <span className="order-last col-span-2 text-muted-foreground sm:hidden">{said.join(" · ")}</span>
          <span className="hidden grid-cols-4 text-right tabular-nums sm:grid">
            {parts.map(({ a, n }) => (
              <span key={a} className={cn(!n && "text-muted-foreground")}>
                {n}
              </span>
            ))}
          </span>
          <ChevronDown aria-hidden="true" className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
        </button>
      </h3>
      {open && <QuestionDetail q={q} data={data} />}
    </li>
  );
}

function QuestionDetail({ q, data }: { q: Question; data: BasicsFile }) {
  const na = withAnswer(data, q.id, "na");
  return (
    <div className="px-2 pb-12 pt-3 text-sm">
      <dl className="grid max-w-3xl gap-x-6 gap-y-1 sm:grid-cols-[7rem_1fr]">
        <dt className="text-muted-foreground">What it means</dt>
        <dd className="mb-2">{q.means}</dd>
        <dt className="text-muted-foreground">{q.promise?.kind ?? "Promise"}</dt>
        <dd>
          {q.promise ? (
            <>
              {q.promise.text}{" "}
              <a href={q.promise.url} target="_blank" rel="noreferrer" className={cn(link, "text-muted-foreground")}>
                {q.promise.who}
              </a>
            </>
          ) : (
            "We found no rule or promise about this."
          )}
        </dd>
      </dl>
      {([...COUNTED, "na"] as Answer[]).map((a) => {
        const list = a === "na" ? na : withAnswer(data, q.id, a);
        if (!list.length) return null;
        return (
          <section key={a} className="mt-8">
            <h4 className="flex items-center gap-2 font-semibold">
              <Sign answer={a} />
              {ANSWER[a]}
              <span className="font-normal text-muted-foreground">
                {count(list.length, "app")}
                {a === "na" && ", not counted above"}
              </span>
            </h4>
            {a === "unknown" ? (
              <p className="mt-2 max-w-3xl pl-6">
                {list.map((app, i) => (
                  <Fragment key={app.slug}>
                    {i > 0 && ", "}
                    <AppLink app={app} />
                  </Fragment>
                ))}
              </p>
            ) : (
              <ul className="mt-1">
                {list.map((app) => (
                  <li key={app.slug} className="grid gap-x-6 py-2 pl-6 sm:grid-cols-[11rem_1fr]">
                    <span>
                      <AppLink app={app} />
                    </span>
                    <Reason given={app.answers[q.id]} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

const AppLink = ({ app }: { app: TestedApp }) => (
  <Link to={`/basics?open=${app.slug}`} preventScrollReset className="rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
    {app.name}
  </Link>
);

// ---- The apps

function Apps({ data, open, onOpen }: { data: BasicsFile; open: string | null; onOpen: (key: string | null) => void }) {
  const cell = "border-b border-border";
  return (
    <>
      <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground" aria-label="Signs">
        {([...COUNTED, "na"] as Answer[]).map((a) => (
          <li key={a} className="flex items-center gap-1.5">
            <Sign answer={a} />
            {ANSWER[a]}
          </li>
        ))}
      </ul>
      <div role="region" aria-label="Apps and their answers" tabIndex={0} className="relative -mx-4 overflow-x-auto px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring md:-mx-8 md:px-8 xl:mx-0 xl:overflow-visible xl:px-0">
        <table className="w-full min-w-[1080px] table-fixed border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th scope="col" className={cn(cell, "sticky left-0 z-20 w-40 bg-background pb-2 text-left align-bottom font-medium xl:top-16 xl:w-48")}>
                App
              </th>
              {data.questions.map((q) => (
                <th key={q.id} scope="col" className={cn(cell, "bg-background px-0.5 pb-2 pt-3 align-bottom text-xs font-normal leading-tight text-muted-foreground xl:sticky xl:top-16 xl:z-10")}>
                  <Link to={`/basics?open=${q.id}`} preventScrollReset title={q.ask} className="rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                    {q.short}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.apps.map((app) => (
              <AppRow key={app.slug} app={app} questions={data.questions} open={open === app.slug} onOpen={onOpen} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function AppRow({ app, questions, open, onOpen }: { app: TestedApp; questions: Question[]; open: boolean; onOpen: (key: string | null) => void }) {
  const ref = useInView<HTMLTableRowElement>(open);
  const shown = inGallery(app);
  const cell = cn("border-b border-border", open && "border-transparent");
  return (
    <>
      <tr ref={ref} className="group scroll-mt-32">
        <th scope="row" className={cn(cell, "sticky left-0 z-[5] bg-background p-0 text-left font-normal")}>
          <button type="button" aria-expanded={open} onClick={() => onOpen(open ? null : app.slug)} className="flex min-h-10 w-full items-center gap-2 rounded-md py-1.5 pr-2 text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            <AppIcon app={shown ?? { id: app.slug, name: app.name }} size={22} />
            <span className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">{app.name}</span>
            <ChevronDown aria-hidden="true" className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
          </button>
        </th>
        {questions.map((q) => {
          const a = app.answers[q.id][0];
          return (
            <td key={q.id} title={`${q.short}: ${ANSWER[a].toLowerCase()}`} className={cn(cell, "p-0 group-hover:bg-secondary/50")}>
              <Sign answer={a} className="mx-auto" />
              <span className="sr-only">{ANSWER[a]}</span>
            </td>
          );
        })}
      </tr>
      {open && (
        <tr>
          <td colSpan={questions.length + 1} className="border-b border-border p-0">
            <div className="sticky left-0 w-[calc(100vw-2rem)] pb-10 pt-2 md:w-[calc(100vw-4rem)] xl:static xl:w-auto xl:pl-[30px]">
              <p className="flex flex-wrap gap-x-5 gap-y-1">
                {shown && (
                  <Link to={`/app/${encodeURIComponent(shown.id)}`} className={link}>
                    {app.name} in the gallery
                  </Link>
                )}
                {app.url && (
                  <a href={app.url} target="_blank" rel="noreferrer" className={link}>
                    Website
                  </a>
                )}
                {app.code && (
                  <a href={app.code} target="_blank" rel="noreferrer" className={link}>
                    Code
                  </a>
                )}
              </p>
              <dl className="mt-3">
                {questions.map((q) => {
                  const given = app.answers[q.id];
                  return (
                    <div key={q.id} className="grid gap-x-6 py-2 sm:grid-cols-[19rem_7rem_1fr]">
                      <dt className="text-muted-foreground">{q.ask}</dt>
                      <dd className="flex items-start gap-1.5 sm:pt-0">
                        <Sign answer={given[0]} className="mt-0.5" />
                        <span className="sr-only sm:not-sr-only">{given[0] === "unknown" ? "Can’t say" : ANSWER[given[0]]}</span>
                        <span className="min-w-0 sm:hidden">
                          <Reason given={given} />
                        </span>
                      </dd>
                      <dd className="hidden sm:block">
                        <Reason given={given} />
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// ---- Solid as a whole

function Whole({ data }: { data: BasicsFile }) {
  const columns = "md:grid-cols-[14rem_1fr_1.5fr]";
  const label = "text-muted-foreground md:sr-only";
  return (
    <div className="text-sm">
      <div aria-hidden="true" className={cn("hidden gap-x-8 border-b border-border pb-2 text-muted-foreground md:grid", columns)}>
        <span className="col-start-2">Promise</span>
        <span>What we found</span>
      </div>
      {data.solid.map((s) => (
        <div key={s.id} className={cn("grid gap-x-8 gap-y-2 border-b border-border py-5", columns)}>
          <h3 className="font-medium">{s.ask}</h3>
          <div>
            <p className={label}>Promise</p>
            {s.promise ? (
              <p>
                {s.promise}{" "}
                {s.who && (
                  <a href={s.who[1]} target="_blank" rel="noreferrer" className={cn(link, "text-muted-foreground")}>
                    {s.who[0]}
                  </a>
                )}
              </p>
            ) : (
              <p className="text-muted-foreground">None found</p>
            )}
          </div>
          <div>
            <p className={label}>What we found</p>
            <p>{s.found}</p>
            <p className="mt-1 flex flex-wrap gap-x-4 text-muted-foreground">
              <Sources links={s.sources} />
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

function signUp(s: SignUp, checked: string): string {
  if (s === "moving") return `Not reachable on ${checked}, may be moving`;
  if (s === "unreachable") return `Not reachable on ${checked}`;
  return { open: "Open", closed: "Closed for now", soon: "Not started yet", unknown: "Not clear" }[s];
}

function Providers({ list, checked }: { list: Provider[]; checked: string }) {
  const cell = "border-b border-border py-2.5 pr-6 text-left align-top font-normal";
  const wide = "hidden md:table-cell";
  return (
    <table className="w-full border-separate border-spacing-0 text-sm">
      <thead className="text-muted-foreground">
        <tr>
          <th scope="col" className={cell}>Provider</th>
          <th scope="col" className={cn(cell, "w-32 md:w-auto")}>Sign-up</th>
          <th scope="col" className={cn(cell, wide)}>Place</th>
          <th scope="col" className={cn(cell, wide)}>Access rules</th>
          <th scope="col" className={cn(cell, wide, "pr-0")}>Good to know</th>
        </tr>
      </thead>
      <tbody>
        {list.map((p) => (
          <tr key={p.name}>
            <th scope="row" className={cn(cell, "[overflow-wrap:anywhere] md:whitespace-nowrap")}>
              {p.url ? (
                <a href={p.url} target="_blank" rel="noreferrer" className={link}>
                  {p.name}
                </a>
              ) : (
                p.name
              )}
              {!p.official && <span className="block text-muted-foreground">Not on the official list</span>}
              {p.note && <span className="mt-0.5 block text-muted-foreground md:hidden">{p.note}</span>}
            </th>
            <td className={cn(cell, p.signUp !== "open" && "text-muted-foreground")}>{signUp(p.signUp, checked)}</td>
            <td className={cn(cell, wide)}>{p.where ?? "–"}</td>
            <td className={cn(cell, wide)}>{p.rules ?? "–"}</td>
            <td className={cn(cell, wide, "pr-0")}>{p.note}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Pairs({ pairs }: { pairs: NonNullable<BasicsFile["pairs"]> }) {
  return (
    <Section id="pairs" title="Do two apps really share data?" intro={`${pairs.how} Tried on ${date(pairs.checked)}.`}>
      <ul className="text-sm">
        {pairs.items.map((p) => (
          <li key={`${p.kind} ${p.from} ${p.to}`} className="grid gap-x-6 gap-y-1 border-b border-border py-4 sm:grid-cols-[7rem_16rem_1fr]">
            <span className="text-muted-foreground">{p.kind}</span>
            <span className="font-medium">
              {p.from} to {p.to}
            </span>
            <span className="flex items-start gap-2">
              <Sign answer={p.a} className="mt-0.5" />
              <span>
                <span className="sr-only">{ANSWER[p.a]}. </span>
                {p.text}
                <Sources links={p.links} />
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function Basics() {
  useHead({
    title: "What Solid apps can really do",
    description: "How many Solid apps let you sign in with any provider, share, delete and use each other’s data: every app, every answer, with sources.",
    path: "/basics",
  });
  const { data, failed } = useBasics();
  const [params, setParams] = useSearchParams();
  const open = params.get("open");

  // Each opened question or app is a step of its own, so that Back closes it again.
  const onOpen = (key: string | null) =>
    setParams(
      (p) => {
        if (key === null) p.delete("open");
        else p.set("open", key);
        return p;
      },
      { preventScrollReset: true }
    );

  const more = params.has("more") || !!data?.questions.some((q) => q.id === open && !q.first);
  const questions = data?.questions.filter((q) => more || q.first) ?? [];
  const checked = data && date(data.checked);

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-10 md:px-8">
      <h1 className="text-2xl font-bold">What Solid apps can really do</h1>
      {!data ? (
        <p className="mt-4 text-sm text-muted-foreground">{failed ? "The answers could not be loaded. Reload the page to try again." : "Loading…"}</p>
      ) : (
        <>
          <Opening data={data} />
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
            With Solid, your data lives in your own store, called a pod, and apps ask to use it there. We tried {data.apps.length} apps on {date(data.tested)}. <a href="#how" className={link}>How we did it</a>
          </p>

          <Section id="questions" title="The basic questions" intro="Select a question to see who promises it, and the answer for each app.">
            <Legend />
            <ul className="-mx-2">
              {questions.map((q) => (
                <QuestionRow key={q.id} q={q} data={data} open={open === q.id} onOpen={onOpen} />
              ))}
            </ul>
            {!more && (
              <Button variant="outline" className="mt-5" onClick={() => setParams((p) => (p.set("more", "1"), p), { replace: true, preventScrollReset: true })}>
                Show {data.questions.length - questions.length} more questions
              </Button>
            )}
            <p className="mt-6 max-w-2xl text-sm text-muted-foreground">Apps for which a question makes no sense aren’t counted in it, so the numbers don’t always add up to {data.apps.length}.</p>
          </Section>

          <Section
            id="apps"
            title={`The ${data.apps.length} apps`}
            intro={`In alphabetical order, because this is no ranking: a file manager and a diary have different jobs. ${data.library.length} apps are built on the same library, solidpod, so they share many answers. Select an app to see all its answers.`}
          >
            <Apps data={data} open={open} onOpen={onOpen} />
          </Section>

          {data.pairs && <Pairs pairs={data.pairs} />}

          <Section id="solid" title="Solid as a whole" intro={`Some basics don’t depend on the apps. Checked on ${checked}.`}>
            <Whole data={data} />
            <h3 className="mt-12 text-base font-semibold">Pod providers</h3>
            <p className="mb-3 mt-1.5 max-w-2xl text-sm text-muted-foreground">
              Looked at on {checked}, without signing up. Most are on the{" "}
              <a href="https://solidproject.org/get_a_pod" target="_blank" rel="noreferrer" className={link}>
                official list
              </a>
              . WAC and ACP are the two systems for access rules.
            </p>
            <Providers list={data.providers} checked={checked!} />
          </Section>

          <Section id="how" title="How we did it">
            <div className="max-w-2xl space-y-3 text-sm leading-relaxed">
              <p>
                We took the apps on the Solid Project’s{" "}
                <a href="https://solidproject.org/apps" target="_blank" rel="noreferrer" className={link}>
                  list of apps
                </a>{" "}
                and this gallery, which is judged by the same questions. We used them on {date(data.tested)}, and the gallery on {checked}, with a test server on our own computer, the Community Solid Server, and with invented people. Real providers may behave differently.
              </p>
              <p>Where we couldn’t try something, we read the public code or the app’s own description. Next to each answer we have, it says which of these it was. “We didn’t see it” doesn’t prove that it isn’t there, and apps may have changed since.</p>
              <p>Most of these apps have a working website, so they are probably better than the average Solid app.</p>
              <p>We found no survey of what the Solid community thinks its apps can do. What single people said is their own view, so we compare with written rules and promises only.</p>
              <p>
                Is something wrong?{" "}
                <a href={REPORT} target="_blank" rel="noreferrer" className={link}>
                  Report it on GitHub
                </a>
                , and we will correct it.
              </p>
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
