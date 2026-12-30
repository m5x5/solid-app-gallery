import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronDown, ExternalLink } from "lucide-react";
import { AppIcon } from "@/components/AppIcon";
import { AuthorAvatar } from "@/components/AuthorAvatar";
import { TechnologyHistory } from "@/components/TechnologyHistory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apps, needsContribution, participation, type App, type Author } from "@/lib/apps";
import { Experimental } from "@/components/Experimental";
import { useHead } from "@/lib/seo";
import { COLOR, PAGE, REGISTRY, SOLID, useTechnology, type Registry, type TechnologyFile } from "@/lib/technology";
import { cn } from "@/lib/utils";

// How many apps use which library, from the same file as an app's Technology tab.

interface Row {
  key: string;
  name: string;
  apps: App[];
  url?: string;
  color?: string;
}

const VIEWS = ["libraries", "over-time", "languages", "people"] as const;
type View = (typeof VIEWS)[number];
type Counted = "solid" | "all" | "languages";
const FIRST = 20;

/** The apps the gallery shows whose code is known; an app listed twice (same name and repository) counts once. */
function known(data: TechnologyFile): App[] {
  const seen = new Set<string>();
  return [...apps, ...participation, ...needsContribution].filter((a) => {
    const t = data.apps[a.id];
    const key = t && `${a.name.toLowerCase()} ${t.repo}`;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function count(data: TechnologyFile, list: App[]): Record<Counted, Row[]> {
  const libs = new Map<string, Row>();
  const languages = new Map<string, Row>();
  const add = (to: Map<string, Row>, app: App, row: Omit<Row, "apps">) => {
    const r = to.get(row.key) ?? { ...row, apps: [] };
    to.set(row.key, r);
    r.apps.push(app);
  };
  for (const app of list) {
    const t = data.apps[app.id];
    for (const [registry, name, , dev] of t.packages) {
      if (!dev) add(libs, app, { key: `${registry}:${name}`, name, url: PAGE[registry](name) });
    }
    const main = t.languages[0]?.[0];
    if (main) add(languages, app, { key: main, name: main, color: COLOR[main] });
  }
  const sorted = (m: Map<string, Row>) => [...m.values()].sort((a, b) => b.apps.length - a.apps.length || a.name.localeCompare(b.name));
  const all = sorted(libs);
  // The same name in two registries is two libraries, e.g. rdflib for JavaScript and for Python.
  const names = new Map<string, number>();
  for (const r of all) names.set(r.name, (names.get(r.name) ?? 0) + 1);
  for (const r of all) if (names.get(r.name)! > 1) r.name += ` (${REGISTRY[r.key.split(":")[0] as Registry]})`;
  return { solid: all.filter((r) => SOLID.test(r.name)), all, languages: sorted(languages) };
}

interface Person extends Author {
  apps: App[];
  languages: Row[];
  solid: Row[];
  other: Row[];
}

interface Maker {
  author: Author;
  apps: App[];
}

/** The people and teams who made these apps, the ones with most apps first. */
function makersOf(list: App[]): Maker[] {
  const by = new Map<string, Maker>();
  for (const app of list) {
    const seen = new Set<string>();
    for (const author of app.authors ?? []) {
      if (author.role === "provider" || seen.has(author.id)) continue;
      seen.add(author.id);
      const p = by.get(author.id) ?? { author, apps: [] };
      by.set(author.id, p);
      p.apps.push(app);
    }
  }
  return [...by.values()].sort((a, b) => b.apps.length - a.apps.length || a.author.name.localeCompare(b.author.name));
}

/** Who made the apps, and what they build with. */
function people(data: TechnologyFile, list: App[]): Person[] {
  return makersOf(list).map(({ author, apps }) => {
    const { solid, all, languages } = count(data, apps);
    return { ...author, apps, languages, solid, other: all.filter((r) => !solid.includes(r)) };
  });
}

const pill = "flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring";

function AppPills({ apps }: { apps: App[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {[...apps]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((a) => (
          <li key={a.id}>
            <Link to={`/app/${encodeURIComponent(a.id)}?tab=technology`} className={cn(pill, "pl-1.5")}>
              <AppIcon app={a} size={22} rounded="rounded-full" />
              {a.name}
            </Link>
          </li>
        ))}
    </ul>
  );
}

/** People first, each with their apps next to them; apps nobody is named for come last. */
function MakersWithApps({ apps }: { apps: App[] }) {
  const makers = makersOf(apps);
  const named = new Set(makers.flatMap((m) => m.apps.map((a) => a.id)));
  const rest = apps.filter((a) => !named.has(a.id));
  const row = "grid gap-x-6 gap-y-2 py-2 sm:grid-cols-[15rem_1fr]";
  return (
    <ul>
      {makers.map(({ author, apps }) => (
        <li key={author.id} className={row}>
          <Link
            to={`/technology?view=people&open=${encodeURIComponent(author.id)}`}
            className="flex min-h-8 min-w-0 items-center gap-3 self-start rounded-md text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            <AuthorAvatar author={author} className="size-7 text-[10px]" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{author.name}</span>
          </Link>
          <div className="pl-10 sm:pl-0">
            <AppPills apps={apps} />
          </div>
        </li>
      ))}
      {rest.length > 0 && (
        <li className={row}>
          <span className="flex min-h-8 items-center self-start text-sm text-muted-foreground sm:pl-10">No maker named</span>
          <div className="pl-10 sm:pl-0">
            <AppPills apps={rest} />
          </div>
        </li>
      )}
    </ul>
  );
}

function Libraries({ title, rows, view, of }: { title: string; rows: Row[]; view: "solid" | "all"; of: number }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  const shown = all ? rows : rows.slice(0, 12);
  return (
    <section>
      <h3 className="mb-2 text-sm text-muted-foreground">{title}</h3>
      <ul className="flex flex-wrap gap-2">
        {shown.map((r) => (
          <li key={r.key}>
            <Link to={`/technology?${view === "all" ? "all=1&" : ""}open=${encodeURIComponent(r.key)}`} className={pill}>
              <span className="[overflow-wrap:anywhere]">{r.name}</span>
              {of > 1 && <span className="text-muted-foreground tabular-nums">{r.apps.length}</span>}
            </Link>
          </li>
        ))}
        {shown.length < rows.length && (
          <li>
            <button type="button" onClick={() => setAll(true)} className="rounded-full px-3 py-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              {rows.length - shown.length} more
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}

function People({ rows, open, onOpen }: { rows: Person[]; open: string | null; onOpen: (key: string | null) => void }) {
  return (
    <ul className="-mx-2">
      {rows.map((p) => {
        const isOpen = p.id === open;
        const n = p.apps.length;
        return (
          <Entry key={p.id} open={isOpen}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => onOpen(isOpen ? null : p.id)}
              className="grid w-full grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1.5 rounded-lg px-2 py-2.5 text-left text-sm outline-none hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[17rem_10rem_1fr_auto]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <AuthorAvatar author={p} className="size-8 text-xs" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block text-muted-foreground">
                    {n} {n === 1 ? "app" : "apps"}
                  </span>
                </span>
              </span>
              <span className="order-3 col-span-2 flex flex-wrap gap-x-3 gap-y-1 pl-11 sm:order-none sm:col-span-1 sm:pl-0">
                {p.languages.slice(0, 3).map((l) => (
                  <span key={l.key} className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2.5 rounded-full bg-muted-foreground/40 ring-1 ring-foreground/15" style={{ backgroundColor: l.color }} />
                    {l.name}
                  </span>
                ))}
              </span>
              <span className="order-4 col-span-2 min-w-0 truncate pl-11 text-muted-foreground sm:order-none sm:col-span-1 sm:pl-0">
                {p.solid.map((r) => r.name).join(", ") || "No Solid libraries"}
              </span>
              <ChevronDown aria-hidden="true" className={cn("size-4 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
            </button>
            {isOpen && (
              <div className="space-y-5 px-2 pb-8 pt-3 sm:pl-[18.5rem]">
                <section>
                  <h3 className="mb-2 text-sm text-muted-foreground">Apps</h3>
                  <AppPills apps={p.apps} />
                </section>
                <Libraries title="Solid and linked data" rows={p.solid} view="solid" of={n} />
                <Libraries title="Other libraries" rows={p.other} view="all" of={n} />
                <Link to={`/author/${encodeURIComponent(p.id)}`} className="inline-block text-sm text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground">
                  Profile of {p.name}
                </Link>
              </div>
            )}
          </Entry>
        );
      })}
    </ul>
  );
}

/** One slice: how many of all apps this is. */
function Share({ n, of }: { n: number; of: number }) {
  const part = n / of;
  const percent = part * 100;
  // A stroke as wide as the circle's radius fills it like a pie.
  return (
    <figure className="flex items-center gap-4 self-start">
      <svg viewBox="0 0 32 32" className="size-20 shrink-0 -rotate-90" aria-hidden="true">
        <circle cx="16" cy="16" r="16" className="fill-foreground/10" />
        <circle cx="16" cy="16" r="8" fill="none" strokeWidth="16" pathLength="100" strokeDasharray={`${percent} ${100 - percent}`} className="stroke-brand" />
      </svg>
      <figcaption className="text-sm">
        <span className="block text-2xl font-bold tabular-nums">{percent < 1 ? "<1" : Math.round(percent)}%</span>
        <span className="text-muted-foreground">
          {n} of {of} apps
        </span>
      </figcaption>
    </figure>
  );
}

/** Scrolls to an entry that is already open when the list appears, as after a link to it. */
function useShowOpen(isOpen: boolean) {
  const ref = useRef<HTMLLIElement>(null);
  const atStart = useRef(isOpen);
  useEffect(() => {
    if (atStart.current) ref.current?.scrollIntoView({ block: "center" });
  }, []);
  return ref;
}

function Entry({ open, children }: { open: boolean; children: ReactNode }) {
  return <li ref={useShowOpen(open)}>{children}</li>;
}

function Bars({ rows, of, open, onOpen }: { rows: Row[]; of: number; open: string | null; onOpen: (key: string | null) => void }) {
  const max = rows[0]?.apps.length ?? 1;
  return (
    <ul className="-mx-2">
      {rows.map((r) => {
        const isOpen = r.key === open;
        const n = r.apps.length;
        return (
          <Entry key={r.key} open={isOpen}>
            <button
              type="button"
              aria-expanded={isOpen}
              aria-label={`${r.name}: ${n} ${n === 1 ? "app" : "apps"}`}
              onClick={() => onOpen(isOpen ? null : r.key)}
              className="group grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 rounded-lg px-2 py-2 text-left text-sm outline-none hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[17rem_1fr_auto]"
            >
              <span className="flex min-w-0 items-center gap-2">
                {r.color && <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full ring-1 ring-foreground/15" style={{ backgroundColor: r.color }} />}
                <span className="min-w-0 [overflow-wrap:anywhere]">{r.name}</span>
              </span>
              <span className="order-last col-span-2 block sm:order-none sm:col-span-1">
                <span className="flex items-center gap-2.5">
                  <span className="block h-3 min-w-1 rounded-r bg-brand" style={{ width: `calc((100% - 2rem) * ${n / max})` }} />
                  <span className="hidden tabular-nums sm:inline">{n}</span>
                </span>
              </span>
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className="tabular-nums text-foreground sm:hidden">{n}</span>
                <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", isOpen && "rotate-180")} />
              </span>
            </button>
            {isOpen && (
              <div className="grid gap-x-4 gap-y-5 px-2 pb-8 pt-4 sm:grid-cols-[17rem_1fr]">
                <Share n={n} of={of} />
                <div className="-my-2">
                <MakersWithApps apps={r.apps} />
                {r.url && (
                  <a href={r.url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                    About {r.name}
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                  </a>
                )}
                </div>
              </div>
            )}
          </Entry>
        );
      })}
    </ul>
  );
}

export function Technology() {
  useHead({
    title: "Technology",
    description: "Which libraries and languages Solid apps are built with, how many apps use each, and how that changed over time.",
    path: "/technology",
  });
  const { data, failed } = useTechnology();
  const [params, setParams] = useSearchParams();
  const [find, setFind] = useState("");
  const [more, setMore] = useState(false);
  const view: View = VIEWS.find((v) => v === params.get("view")) ?? "libraries";
  // Only the libraries for Solid and linked data, unless asked for all of them.
  const everything = params.has("all");
  // `apps` is replaced when the catalog reloads; App renders this page again then.
  const list = useMemo(() => (data ? known(data) : []), [data, apps]);
  const rows = useMemo(() => (data ? count(data, list) : undefined), [data, list]);
  const makers = useMemo(() => (data ? people(data, list) : []), [data, list]);

  function set(name: string, value: string | null, clear: string[] = []) {
    setParams(
      (p) => {
        if (value === null) p.delete(name);
        else p.set(name, value);
        clear.forEach((c) => p.delete(c));
        return p;
      },
      { replace: true, preventScrollReset: true }
    );
  }

  const q = find.trim().toLowerCase();
  const found = view === "people" || view === "over-time" ? [] : (rows?.[view === "languages" ? "languages" : everything ? "all" : "solid"].filter((r) => r.name.toLowerCase().includes(q)) ?? []);
  // A person is also found by a library or language: "who uses soukai?"
  const persons = view !== "people" ? [] : makers.filter((p) => !q || [p, ...p.solid, ...p.other, ...p.languages].some((x) => x.name.toLowerCase().includes(q)));
  const total = found.length + persons.length;
  const open = params.get("open");
  // A link to one library or person shows it, also when it is further down.
  const first = <T,>(items: T[], key: (item: T) => string) => (more || q ? items : items.filter((x, i) => i < FIRST || key(x) === open));
  const shown = first(found, (r) => r.key);
  const shownPersons = first(persons, (p) => p.id);
  const findLabel = view === "people" ? "Find a person or library" : "Find a library";
  const date = data && new Date(data.read).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-10 md:px-8">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-2xl font-bold">What Solid apps are built with</h1>
        <Experimental />
      </div>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        {list.length > 0 ? `${list.length} apps have public code the gallery can read. ` : ""}
        {view === "languages"
          ? "Select a language to see who writes mainly in it, and their apps."
          : view === "people"
            ? "Select a person or team to see their apps and what they build with."
            : view === "over-time"
              ? "See which libraries they took up and dropped over the years."
            : "Select a library to see who uses it, and in which apps."}
      </p>
      <p className="mt-1 text-sm">
        <Link to="/basics" className="text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground">
          What Solid apps can really do
        </Link>
      </p>

      <Tabs
        value={view}
        onValueChange={(v) => {
          setFind("");
          setMore(false);
          set("view", v === "libraries" ? null : v, ["open", "all", "quiet", "share", "lines"]);
        }}
        className="mt-8"
      >
        <TabsList aria-label="What to count">
          <TabsTrigger value="libraries">Libraries</TabsTrigger>
          <TabsTrigger value="over-time">Over time</TabsTrigger>
          <TabsTrigger value="languages">Languages</TabsTrigger>
          <TabsTrigger value="people">People</TabsTrigger>
        </TabsList>
        <TabsContent value={view}>
          {failed ? (
            <p className="text-sm text-muted-foreground">The list of libraries could not be loaded. Reload the page to try again.</p>
          ) : !rows || !list.length ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : view === "over-time" ? (
            <>
              <TechnologyHistory list={list} params={params} set={set} />
              <p className="mt-10 max-w-prose text-sm text-muted-foreground">
                Read from the history of the apps’ public repositories on {date}. Only apps in the gallery with public code count, so apps that disappeared earlier are missing. An app counts from the day it named a
                library, whether or not it used it. Still worked on means that somebody changed the code in the 12 months before. The lines on why a library came or went are read from commits, pull requests, issues, the makers’ own notes, the forum, the chat and talks; many changes have none.
              </p>
            </>
          ) : (
            <>
              {view !== "languages" && (
                <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-4">
                  <Input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={findLabel} aria-label={findLabel} className="max-w-xs" />
                  {view === "libraries" && (
                    <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                      <Switch
                        checked={everything}
                        onCheckedChange={(on) => {
                          setMore(false);
                          set("all", on ? "1" : null);
                        }}
                      />
                      Show all, not only for Solid
                    </label>
                  )}
                </div>
              )}
              {view === "people" ? (
                <People rows={shownPersons} open={open} onOpen={(k) => set("open", k)} />
              ) : (
                <Bars rows={shown} of={list.length} open={open} onOpen={(k) => set("open", k)} />
              )}
              {!total && <p className="text-sm text-muted-foreground">Nothing matches “{find.trim()}”.</p>}
              {shown.length + shownPersons.length < total && (
                <Button variant="outline" className="mt-5" onClick={() => setMore(true)}>
                  Show all {total}
                </Button>
              )}
              <p className="mt-10 max-w-prose text-sm text-muted-foreground">
                Read from the apps’ public repositories on {date}.{" "}
                {view === "languages"
                  ? "The main language is the one with the most code."
                  : "Counted are the libraries a project names itself, without those only used for development."}
              </p>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
