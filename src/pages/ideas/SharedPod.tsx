import { useEffect, useMemo, useState } from "react";
import { ListTree } from "lucide-react";
import { apps } from "@/lib/apps";
import { opOf, type AppActions, type Op } from "./data";
import { useJourneyShapes, type ShapesOf } from "./fields";
import { completeness, ownKinds, profileKind, sharedKinds, waysOf, type Kind } from "./lookup";
import { OpMark } from "./parts";
import { AppName, Detail, KindPanel, KindRow, Place, SingleKinds, useOpenKind, WayDetail, WAYS } from "./SameData";

// One pod with all apps in it: which kinds of data several apps use, how each app
// finds its data (a folder's name says little when it is looked up), and the shared places.
const PLACES: [string, string, (at: string) => boolean][] = [
  ["Profile", "Name, picture, links to your storage", (at) => at.startsWith("{webid}")],
  ["Access rules", "Who may open which file", (at) => /^\{pod\}.*\.ac[lr]$/.test(at)],
  ["Type indexes", "The lists of where your data is", (at) => /^\{pod\}.*TypeIndex(\.ttl)?\}?$/i.test(at)],
  ["Inbox", "Messages and requests from others", (at) => at.startsWith("{pod}inbox/")],
];

const Row = ({ name, note, children }: { name: string; note: string; children: React.ReactNode }) => (
  <li className="grid grid-cols-1 gap-3 py-4 md:grid-cols-[220px_minmax(0,1fr)]">
    <div>
      <h3 className="font-medium">{name}</h3>
      <p className="text-sm text-muted-foreground">{note}</p>
    </div>
    <Apps>{children}</Apps>
  </li>
);
const Apps = ({ children }: { children: React.ReactNode }) => <ul className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">{children}</ul>;

/** Is anything missing? What we know in one line, the gaps on demand. */
function Completeness({ all, shapes }: { all: AppActions[]; shapes: ShapesOf }) {
  const { files, missing } = useMemo(() => completeness(all, shapes), [all, shapes]);
  const kinds = missing.reduce((n, m) => n + m.kind.length, 0), fields = missing.reduce((n, m) => n + m.fields.length, 0);
  const seen = new Set(all.map((a) => a.app.id)), without = apps.filter((a) => !seen.has(a.id));
  return (
    <details className="mt-2 text-sm">
      <summary className="min-h-6 max-w-3xl cursor-pointer">
        {kinds ? `We know the kind of ${files - kinds} of ${files} files` : `We know the kind of all ${files} files`} of the {all.length} apps with a user journey{fields > 0 && `; for ${fields} we don’t know the fields`}. {without.length > 0 && `${without.length} more apps have no user journey yet.`}
      </summary>
      <div className="mt-3 space-y-4 pb-2">
        <ul className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          {missing.map(({ a, kind, fields }) => (
            <AppName key={a.app.id} app={a.app}>
              {kind.length > 0 && <Detail>Kind unknown: <span className="font-mono">{kind.join(", ")}</span></Detail>}
              {fields.length > 0 && <Detail>Fields unknown: <span className="font-mono">{fields.join(", ")}</span></Detail>}
            </AppName>
          ))}
        </ul>
        {without.length > 0 && <p className="max-w-3xl text-muted-foreground">No user journey yet: {without.map((a) => a.name).join(", ")}.</p>}
      </div>
    </details>
  );
}

export function SharedPod({ all }: { all: AppActions[] }) {
  const shapes = useJourneyShapes();
  return shapes ? <Pod all={all} shapes={shapes} /> : <p className="text-sm text-muted-foreground">Loading…</p>;
}

function Pod({ all, shapes }: { all: AppActions[]; shapes: ShapesOf }) {
  const open = useOpenKind();
  const kinds = useMemo(() => sharedKinds(all, shapes), [all, shapes]);
  const single = useMemo(() => ownKinds(all, kinds, shapes), [all, kinds, shapes]);
  // Unfolds for a linked kind, and stays as the reader leaves it when that kind is closed.
  const inside = single.some((x) => x.kinds.some((k) => k.id === open.open));
  const [unfolded, setUnfolded] = useState(inside);
  useEffect(() => { if (inside) setUnfolded(true); }, [inside]);
  const profile = useMemo(() => profileKind(all, shapes), [all, shapes]);
  const panel = (kind: Kind) => <KindPanel kind={kind} shapes={shapes} shared={kinds} single={single} />;
  const ways = useMemo(() => all.map((a) => ({ a, ways: waysOf(a) })), [all]);
  const places = useMemo(
    () =>
      PLACES.map(([name, note, is]) => ({
        name,
        note,
        users: all.flatMap(({ app, actions }) => {
          const ops = new Set<Op>(actions.flatMap((x) => x.does).filter((e) => is(e.at)).map(opOf));
          return ops.size ? [{ app, ops }] : [];
        }),
      })),
    [all]
  );
  return (
    <div className="space-y-10">
      <section>
        <h2 className="text-lg font-semibold">Same kind of data</h2>
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
          Apps that work with the same things, in whatever folder and format. <ListTree className="h-3.5 w-3.5" aria-hidden="true" /> looks the folder up in the type index.
        </p>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Two apps can only read each other’s data if they store the same fields the same way. Open a kind to compare them.</p>
        <Completeness all={all} shapes={shapes} />
        <ul className="mt-2 divide-y divide-border">
          {kinds.map((kind) => (
            <KindRow key={kind.id} kind={kind} note={`${kind.note}. ${kind.apps.size} apps`} open={open} panel={() => panel(kind)}>
              <Apps>
                {[...kind.apps].map(([a, found]) => (
                  <AppName key={a.app.id} app={a.app}><Place found={found} /></AppName>
                ))}
              </Apps>
            </KindRow>
          ))}
        </ul>
        {single.length > 0 && (
          <details className="border-t border-border py-4" open={unfolded} onToggle={(e) => setUnfolded(e.currentTarget.open)}>
            <summary className="min-h-6 cursor-pointer font-medium">Only one app uses these ({single.reduce((n, x) => n + x.kinds.length, 0)} kinds in {single.length} apps)</summary>
            <ul className="mt-2 divide-y divide-border">
              {single.map(({ a, kinds }) => (
                <li key={a.app.id} className="grid grid-cols-1 gap-3 py-4 md:grid-cols-[220px_minmax(0,1fr)]">
                  <ul><AppName app={a.app} /></ul>
                  <SingleKinds a={a} kinds={kinds} open={open} panel={panel} />
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
      <section>
        <h2 className="text-lg font-semibold">How apps find their data</h2>
        <ul className="mt-2 divide-y divide-border">
          {WAYS.map(({ way, name, note }) => (
            <Row key={way} name={name} note={note}>
              {ways.filter((w) => w.ways.has(way)).map(({ a, ways: w }) => (
                <AppName key={a.app.id} app={a.app}><WayDetail way={way} a={a} detail={w.get(way)!} /></AppName>
              ))}
            </Row>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-lg font-semibold">Places every app can meet</h2>
        <ul className="mt-2 divide-y divide-border">
          {places.map((p) => {
            const users = p.users.map(({ app, ops }) => (
              <AppName key={app.id} app={app}>
                <span className="mt-1 flex gap-1.5">{(["read", "write", "delete"] as const).map((op) => ops.has(op) && <OpMark key={op} op={op} />)}</span>
              </AppName>
            ));
            // The profile is a file with fields, so it can be compared like the kinds above.
            return p.name === profile.name ? (
              <KindRow key={p.name} kind={profile} note={p.note} open={open} panel={() => panel(profile)}><Apps>{users}</Apps></KindRow>
            ) : (
              <Row key={p.name} name={p.name} note={p.note}>{users}</Row>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
