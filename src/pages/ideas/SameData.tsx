import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowUpRight, Check, ChevronRight, CircleHelp, Equal, ListTree, Minus, X } from "lucide-react";
import { AppIcon } from "@/components/AppIcon";
import { Button } from "@/components/ui/button";
import type { App } from "@/lib/apps";
import { cn } from "@/lib/utils";
import { curie, localName } from "@/lib/vocab";
import { typeName, words, type AppActions } from "./data";
import { address, closest, compare, fieldsOf, stepsOf, typeWord, type Column, type Field, type Line, type ShapesOf, type Verdict } from "./fields";
import { FieldSteps, StepLink, type FieldUse } from "./FieldSteps";
import { NO_PAGE } from "./known";
import { foldersOf, registered, type Found, type Kind, type Way } from "./lookup";

// The parts of "Same kind of data" and "How apps find their data" that /ideas and an app's Data tab have in common.

export const WAYS: { way: Way; name: string; note: string }[] = [
  { way: "index", name: "Type index", note: "Looks up where each kind of data is, so the folder can have any name" },
  { way: "profile", name: "More links in the profile", note: "Follows links from your profile to other files" },
  { way: "fixed", name: "A fixed folder", note: "Always the same folder name, set in the app" },
  { way: "pick", name: "You choose", note: "Opens the folders and files you pick" },
  { way: "inbox", name: "Inbox", note: "Learns about new things from messages" },
  { way: "shared", name: "List of what is shared with you", note: "A file the app keeps, to find data in other pods" },
  { way: "list", name: "Its own public list", note: "A file others read to find what you published" },
];

/** The open kind is in the address (?kind=), so it can be linked, and Back closes it. */
export function useOpenKind() {
  const go = useNavigate();
  const shown = new URLSearchParams(useLocation().search).get("kind");
  const toggle = (id: string) => {
    // From the address bar, not the last render: two quick clicks would otherwise add two steps back.
    const p = new URLSearchParams(window.location.search), open = p.get("kind"), state = window.history.state?.usr, here = !!state?.kind;
    if (open === id && here) return go(-1);
    if (open === id) p.delete("kind");
    else p.set("kind", id);
    // From one kind straight to the next is one step back, not two.
    go({ search: `?${p}` }, { replace: !!open, state: open ? state : { kind: true }, preventScrollReset: true });
  };
  return { open: shown, toggle };
}
export type OpenKind = ReturnType<typeof useOpenKind>;

// A class without a well-known prefix: where it is from, and its name.
const shortType = (iri: string) => (typeName(iri).includes("://") ? `${new URL(iri).host}: ${localName(iri)}` : typeName(iri));
const FORMATS: Record<string, string> = { JSON: "JSON", encrypted: "encrypted", Turtle: "Turtle, has no class", unknown: "Turtle, class not known", file: "files" };
const formatName = (f: string) => FORMATS[f] ?? shortType(f);

export const Detail = ({ children, className }: { children: React.ReactNode; className?: string }) => <p className={cn("mt-0.5 text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]", className)}>{children}</p>;
export const AppName = ({ app, children }: { app: App; children?: React.ReactNode }) => (
  <li className="min-w-0">
    <Link to={`/app/${encodeURIComponent(app.id)}?tab=data`} className="flex min-h-6 items-center gap-2 text-sm hover:underline">
      <AppIcon app={app} size={22} rounded="rounded-md" /> <span className="min-w-0 truncate">{app.name}</span>
    </Link>
    {children && <div className="pl-[30px]">{children}</div>}
  </li>
);

/** Folder and format of one app. */
export function Place({ found }: { found: Found }) {
  return (
    <Detail>
      {found.way === "index" && (
        <>
          <ListTree className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
          type index{found.place && ", starts in "}
        </>
      )}
      {found.place && <span className="font-mono">{found.place}</span>}
      {found.way === "fixed" && !found.place && (found.others ? "in other people’s pods" : "anywhere in the pod")}
      {found.formats.length > 0 && <span className="block">{found.formats.map(formatName).join(", ")}</span>}
    </Detail>
  );
}

/** What an app uses a way for, in a few words. */
export function WayDetail({ way, a, detail }: { way: Way; a: AppActions; detail: string[] }) {
  if (way !== "index")
    return detail.length > 0 && <Detail><span className={way === "profile" ? "" : "font-mono"}>{detail.slice(0, 4).join(", ")}{detail.length > 4 && ` and ${detail.length - 4} more`}</span></Detail>;
  const kinds = registered(a).map((k) => words(localName(k))), folders = foldersOf(a);
  return (
    <Detail>
      {detail.join(" and ")}: {kinds.join(", ") || "shows every entry"}
      {kinds.length > 0 && folders.length > 0 && <>. New data starts in <span className="font-mono">{folders.slice(0, 3).join(", ")}</span>{folders.length > 3 && ` and ${folders.length - 3} more`}</>}
    </Detail>
  );
}

/** One kind of data in a list: its name opens the comparison below, in place. */
export function KindRow({ kind, note, open, children, panel }: { kind: Kind; note: React.ReactNode; open: OpenKind; children: React.ReactNode; panel: () => React.ReactNode }) {
  const isOpen = open.open === kind.id;
  return (
    <li className="scroll-mt-20 py-4" ref={useArrival(isOpen)}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[220px_minmax(0,1fr)]">
        <div>
          <h3 className="font-medium">
            <button type="button" aria-expanded={isOpen} aria-controls={`kind-${kind.id}`} onClick={() => open.toggle(kind.id)} className="-ml-1 flex min-h-6 items-start gap-1 rounded text-left underline-offset-4 hover:underline focus-visible:outline-2">
              <ChevronRight className={cn("mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-90")} aria-hidden="true" />
              {kind.name}
            </button>
          </h3>
          <p className="text-sm text-muted-foreground">{note}</p>
        </div>
        {children}
      </div>
      <div id={`kind-${kind.id}`} hidden={!isOpen}>{isOpen && <div className="pb-2 pt-5">{panel()}</div>}</div>
    </li>
  );
}
/** Coming from a link, the open kind is brought into view; opening it by hand moves nothing. */
function useArrival<T extends HTMLElement = HTMLLIElement>(isOpen: boolean) {
  const ref = useRef<T>(null), first = useRef(isOpen);
  useEffect(() => {
    if (first.current) ref.current?.scrollIntoView({ block: "start" });
  }, []);
  return ref;
}

/** Kinds only one app has: a button each, and the open one below them. */
export function SingleKinds({ a, kinds, open, panel }: { a: AppActions; kinds: Kind[]; open: OpenKind; panel: (k: Kind) => React.ReactNode }) {
  const opened = kinds.find((k) => k.id === open.open);
  return (
    <div className="scroll-mt-20" ref={useArrival<HTMLDivElement>(!!opened)}>
      <ul className="flex flex-wrap gap-1.5" aria-label={`Only in ${a.app.name}`}>
        {kinds.map((k) => (
          <li key={k.id}>
            <button
              type="button"
              aria-expanded={k === opened}
              aria-controls={`kinds-of-${k.id.split(".")[0]}`}
              onClick={() => open.toggle(k.id)}
              className={cn("min-h-7 rounded-full px-3 py-1 text-left text-sm focus-visible:outline-2", k === opened ? "bg-foreground text-background" : "bg-secondary text-secondary-foreground hover:bg-accent")}
            >
              {k.name}
            </button>
          </li>
        ))}
      </ul>
      <div id={`kinds-of-${kinds[0].id.split(".")[0]}`} hidden={!opened}>{opened && <div className="pb-2 pt-4">{panel(opened)}</div>}</div>
    </div>
  );
}

const ANSWERS = {
  yes: { Icon: Check, label: "Yes" },
  same: { Icon: Equal, label: "Same fields" },
  partly: { Icon: Minus, label: "Partly" },
  no: { Icon: X, label: "No" },
  unknown: { Icon: CircleHelp, label: "Unknown" },
} as const;
export function Verdicts({ list }: { list: Verdict[] }) {
  return (
    <ul className="max-w-3xl space-y-2 text-sm">
      {list.map((v) => {
        const { Icon, label } = ANSWERS[v.answer];
        const code = v.sources?.filter((s) => s.startsWith("http")) ?? [];
        return (
          <li key={v.text} className="flex gap-2">
            <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", v.answer === "yes" || v.answer === "same" ? "text-foreground" : "text-muted-foreground")} aria-hidden="true" />
            <p>
              <span className="sr-only">{label}: </span>
              {v.text}
              {code.map((s, i) => (
                <span key={s}>
                  {" "}
                  <a href={s} target="_blank" rel="noreferrer" className="inline-block min-h-6 text-muted-foreground underline underline-offset-2 hover:text-foreground">
                    {code.length > 1 ? `Code ${i + 1}` : "Code"}
                  </a>
                </span>
              ))}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

const HOW: Record<string, string> = { locked: "encrypted", json: "JSON" };
type UsesOf = (column: Column, field: Field) => FieldUse[];
const Cell = ({ fields, common, word, shapes, usesOf }: { fields: Field[]; common?: string; word: string; shapes: ShapesOf; usesOf: (f: Field) => FieldUse[] }) => (
  <ul className="space-y-1.5">
    {fields.map((f) => (
      <li key={f.path} title={f.note}>
        <span className="flex flex-wrap items-center gap-x-1.5">
          <FieldSteps uses={usesOf(f)} shapes={shapes} word={word} />
          <span>{typeWord(f.type)}</span>
          {f.always && <span className="text-xs text-muted-foreground">always</span>}
        </span>
        {f.path !== common && <span className="block font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{address(f.path)}</span>}
      </li>
    ))}
  </ul>
);
const ColumnHead = ({ column }: { column: Column }) => (
  <span className="block space-y-1">
    {column.apps.map((a) => (
      <span key={a.app.id} className="flex items-center gap-1.5">
        <AppIcon app={a.app} size={18} rounded="rounded" /> <span className="min-w-0 truncate">{a.app.name}</span>
      </span>
    ))}
    {HOW[column.data.how] && <span className="block text-xs font-normal text-muted-foreground">{HOW[column.data.how]}</span>}
  </span>
);
const GROUPS = [
  { match: "same", name: "Same field", note: "Same meaning, same address: a program sees one field" },
  { match: "similar", name: "Same idea, stored differently", note: "Another vocabulary or format: a program sees different fields" },
  { match: "one", name: "Only one app has it", note: "" },
] as const;

/** Fields by app. A table where there is room, on the phone a list of fields with the apps below each. */
function FieldTable({ columns: all, lines, single, shapes, usesOf }: { columns: Column[]; lines: Line[]; single: boolean; shapes: ShapesOf; usesOf: UsesOf }) {
  const [more, setMore] = useState(false);
  const used = all.map((c, i) => ({ c, i })).filter(({ c }) => c.data.fields.length);
  if (!used.length) return null;
  const only = lines.filter((l) => l.match === "one"), few = single ? 12 : 0;
  const hidden = more || only.length <= few + 2 ? 0 : only.length - few;
  const groups = GROUPS.map((g) => ({ ...g, lines: lines.filter((l) => l.match === g.match).slice(0, g.match === "one" && hidden ? few : undefined) })).filter((g) => g.lines.length);
  return (
    <div>
      {groups.length > 0 && (
        <>
          <div className="hidden overflow-x-auto md:block" tabIndex={used.length > 4 ? 0 : undefined} role={used.length > 4 ? "region" : undefined} aria-label={used.length > 4 ? "Fields by app" : undefined}>
            <table className="w-full table-fixed text-left text-sm" style={{ minWidth: 230 + used.length * 150 }}>
              <thead>
                <tr className="align-bottom">
                  <th scope="col" className="sticky left-0 z-10 w-[230px] bg-background py-2 pr-4 font-medium">Field</th>
                  {used.map(({ c, i }) => (
                    <th key={i} scope="col" className="py-2 pr-4 font-medium"><ColumnHead column={c} /></th>
                  ))}
                </tr>
              </thead>
              {groups.map((g) => (
                <tbody key={g.match}>
                  {!single && (
                    <tr className="border-t border-border">
                      <th scope="rowgroup" colSpan={used.length + 1} className="pb-1 pt-4 text-left font-medium">
                        <span className="sticky left-0">{g.name}{g.note && <span className="ml-2 text-xs font-normal text-muted-foreground">{g.note}</span>}</span>
                      </th>
                    </tr>
                  )}
                  {g.lines.map((l) => (
                    <tr key={l.word} className="border-t border-border/60 align-top">
                      <th scope="row" className="sticky left-0 z-10 bg-background py-2 pr-4 font-normal">
                        {l.word}
                        {l.path && <span className="block font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{address(l.path)}</span>}
                      </th>
                      {used.map(({ c, i }) => (
                        <td key={i} className="py-2 pr-4">{l.cells[i] ? <Cell fields={l.cells[i]!} common={l.path} word={l.word} shapes={shapes} usesOf={(f) => usesOf(c, f)} /> : <span className="text-muted-foreground/60" aria-label="not stored">–</span>}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
          <div className="space-y-5 md:hidden">
            {groups.map((g) => (
              <section key={g.match}>
                {!single && <h4 className="text-sm font-medium">{g.name}</h4>}
                {!single && g.note && <p className="text-xs text-muted-foreground">{g.note}</p>}
                <dl className="mt-1 divide-y divide-border/60 text-sm">
                  {g.lines.map((l) => (
                    <div key={l.word} className={cn("py-2.5", single && "grid grid-cols-2 gap-3")}>
                      <dt>
                        {l.word}
                        {l.path && <span className="block font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{address(l.path)}</span>}
                      </dt>
                      {used.filter(({ i }) => l.cells[i]).map(({ c, i }) => (
                        <dd key={i} className={single ? "min-w-0" : "mt-2 grid grid-cols-2 gap-3"}>
                          {!single && <ColumnHead column={c} />}
                          <Cell fields={l.cells[i]!} common={l.path} word={l.word} shapes={shapes} usesOf={(f) => usesOf(c, f)} />
                        </dd>
                      ))}
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        </>
      )}
      {hidden > 0 && (
        <Button variant="outline" size="sm" className="mt-3" onClick={() => setMore(true)}>
          {few ? `Show ${hidden} more fields` : `Show ${hidden} fields only one app has`}
        </Button>
      )}
    </div>
  );
}

function Steps({ list, app }: { list: { step: string; label: string }[]; app: App }) {
  const [more, setMore] = useState(false);
  return (
    <ul className="space-y-1 text-sm">
      {list.slice(0, more ? undefined : 5).map((s) => (
        <li key={s.step}>
          <StepLink app={app} step={s.step} label={s.label} />
        </li>
      ))}
      {!more && list.length > 5 && (
        <li><button type="button" onClick={() => setMore(true)} className="min-h-6 text-muted-foreground underline underline-offset-2 hover:text-foreground">{list.length - 5} more</button></li>
      )}
    </ul>
  );
}
const Classes = ({ list }: { list: string[] }) =>
  list.length > 0 && (
    <p className="text-xs leading-6 text-muted-foreground [overflow-wrap:anywhere]">
      {list.length > 1 ? "Classes" : "Class"}:{" "}
      {list.map((c, i) => (
        <span key={c}>
          {i > 0 && ", "}
          {NO_PAGE.test(c) ? <span className="font-mono">{c}</span> : (
            <a href={c} target="_blank" rel="noreferrer" className="inline-flex min-h-6 items-center gap-0.5 font-mono underline underline-offset-2 hover:text-foreground">
              {curie(c)} <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </span>
      ))}
    </p>
  );

export type Single = { a: AppActions; kinds: Kind[] };
/** Everything about one kind of data: who can read whom, the fields side by side, and where in the apps it is used. */
export function KindPanel({ kind, shapes, shared, single, first }: { kind: Kind; shapes: ShapesOf; shared: Kind[]; single: Single[]; first?: AppActions }) {
  const only = kind.apps.size === 1 ? [...kind.apps][0] : undefined;
  const c = useMemo(() => compare(kind, shapes, first), [kind, shapes, first]);
  const near = useMemo(() => {
    if (!only) return;
    const others = [...shared.flatMap((k) => [...k.apps.keys()].map((app) => ({ kind: k, app }))), ...single.flatMap((s) => s.kinds.map((k) => ({ kind: k, app: s.a })))];
    return closest(kind, only[0], others, shapes);
  }, [kind, only, shared, single, shapes]);
  const steps = [...kind.apps.keys()].filter((a) => !first || a === first).map((a) => ({ a, list: stepsOf(kind, a, shapes) })).filter((s) => s.list.length);
  // Apps with the same fields share a column, but each has its own steps.
  const usesOf = useMemo(() => {
    const own = new Map([...kind.apps.keys()].map((a) => [a, fieldsOf(kind, a, shapes).fields]));
    return (column: Column, field: Field) => column.apps.map((a) => ({ a, field: own.get(a)?.find((f) => f.path === field.path && f.word === field.word) ?? field }));
  }, [kind, shapes]);
  const classes = [...new Set([...kind.apps.values()].flatMap((f) => f.formats))].filter((f) => f.includes("://"));
  const mine = only && fieldsOf(kind, only[0], shapes);
  return (
    <div className="space-y-5">
      {only ? (
        <div className="text-sm">
          {kind.note && <p>{kind.note}.</p>}
          <Place found={only[1]} />
          {mine!.how === "locked" && <p className="mt-1">Other apps can’t read it, because it is encrypted.</p>}
          {!mine!.fields.length && mine!.how !== "file" && <p className="mt-1">Fields unknown.</p>}
        </div>
      ) : (
        <Verdicts list={c.verdicts} />
      )}
      <FieldTable columns={c.columns} lines={c.lines} single={!!only} shapes={shapes} usesOf={usesOf} />
      {only && (
        <p className="text-sm">
          {near ? (
            <>
              Closest in another app: <Link to={`/app/${encodeURIComponent(near.app.app.id)}?tab=data&kind=${near.kind.id}`} className="underline underline-offset-2">{near.kind.name}</Link> in {near.app.app.name}. Same fields: {near.words.join(", ")}.
            </>
          ) : (
            mine!.how === "rdf" && "No other app here stores something close to this."
          )}
        </p>
      )}
      {steps.length > 0 &&
        (only || first ? (
          <div>
            <h4 className="text-sm font-medium">Where {steps[0].a.app.name} uses it</h4>
            <Steps list={steps[0].list} app={steps[0].a.app} />
          </div>
        ) : (
          <details className="text-sm">
            <summary className="min-h-6 cursor-pointer">Where the apps use it</summary>
            <ul className="mt-3 grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {steps.map(({ a, list }) => (
                <AppName key={a.app.id} app={a.app}><Steps list={list} app={a.app} /></AppName>
              ))}
            </ul>
          </details>
        ))}
      <div>
        <Classes list={classes} />
        {only && !first && (
          <Link to={`/app/${encodeURIComponent(only[0].app.id)}?tab=data`} className="inline-flex min-h-6 items-center text-sm underline underline-offset-2">
            All data of {only[0].app.name}
          </Link>
        )}
      </div>
    </div>
  );
}
