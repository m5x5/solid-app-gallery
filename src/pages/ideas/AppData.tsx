import { useMemo } from "react";
import { Link } from "react-router-dom";
import { AppIcon } from "@/components/AppIcon";
import { useJourneyActions } from "./data";
import { compare, useJourneyShapes } from "./fields";
import { ownKinds, sharedKinds, waysOf } from "./lookup";
import { KindPanel, KindRow, Place, SingleKinds, useOpenKind, WayDetail, WAYS } from "./SameData";

// For the Data tab of one app: the same as on /ideas, but only what this app has part in, seen from its side.
// The shared places (profile, access rules, inbox) are left out: "In the pod" below lists them already.
export default function AppData({ appId, className }: { appId: string; className?: string }) {
  const all = useJourneyActions(), shapes = useJourneyShapes(), open = useOpenKind();
  const a = all?.find((x) => x.app.id === appId);
  const kinds = useMemo(() => (all && shapes ? sharedKinds(all, shapes) : []), [all, shapes]);
  const single = useMemo(() => (all && shapes ? ownKinds(all, kinds, shapes) : []), [all, kinds, shapes]);
  const mine = useMemo(() => (a && shapes ? kinds.filter((k) => k.apps.has(a)).map((kind) => ({ kind, verdict: compare(kind, shapes, a).verdicts[0] })) : []), [a, kinds, shapes]);
  if (!a || !shapes) return null;
  const own = single.find((s) => s.a === a)?.kinds ?? [], ways = waysOf(a);
  const panel = (kind: (typeof kinds)[number]) => <KindPanel kind={kind} shapes={shapes} shared={kinds} single={single} first={a} />;
  return (
    <div className={className}>
      {(mine.length > 0 || own.length > 0) && (
        <section className="mb-10">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">Same kind of data</h2>
            <Link to="/data-use" className="inline-flex min-h-6 items-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">All apps</Link>
          </div>
          {mine.length > 0 && <p className="mt-1 text-sm text-muted-foreground">Other apps that work with the same things as {a.app.name}. Open one to compare the fields.</p>}
          <ul className="mt-2 divide-y divide-border">
            {mine.map(({ kind, verdict }) => (
              <KindRow key={kind.id} kind={kind} note={null} open={open} panel={() => panel(kind)}>
                <div className="min-w-0 max-md:pl-4">
                  <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
                    {[...kind.apps.keys()].filter((x) => x !== a).map((x) => (
                      <li key={x.app.id}>
                        <Link to={`/app/${encodeURIComponent(x.app.id)}?tab=data&kind=${kind.id}`} className="flex min-h-6 items-center gap-1.5 text-sm hover:underline">
                          <AppIcon app={x.app} size={18} rounded="rounded" /> {x.app.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {open.open === kind.id ? <Place found={kind.apps.get(a)!} /> : verdict && <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground">{verdict.text}</p>}
                </div>
              </KindRow>
            ))}
          </ul>
          {own.length > 0 && (
            <div className={mine.length ? "border-t border-border pt-4" : "pt-2"}>
              <h3 className="mb-3 font-medium">Only in {a.app.name}</h3>
              <SingleKinds a={a} kinds={own} open={open} panel={panel} />
            </div>
          )}
        </section>
      )}
      {ways.size > 0 && (
        <section>
          <h2 className="text-lg font-semibold">How {a.app.name} finds its data</h2>
          <ul className="mt-2 divide-y divide-border">
            {WAYS.filter((w) => ways.has(w.way)).map(({ way, name, note }) => (
              <li key={way} className="grid grid-cols-1 gap-x-3 gap-y-1 py-3 md:grid-cols-[220px_minmax(0,1fr)]">
                <h3 className="font-medium">{name}</h3>
                <div className="min-w-0">
                  <p className="text-sm text-muted-foreground">{note}</p>
                  <WayDetail way={way} a={a} detail={ways.get(way)!} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
