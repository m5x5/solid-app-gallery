import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AppIcon } from "@/components/AppIcon";
import { stepPath } from "@/lib/journeys";
import { isRule, opOf, thing, type Action, type AppActions, type Effect } from "./data";
import { Chip, OpMark } from "./parts";

// Steps that do the same to the pod, across all apps. Nobody has to sort steps
// into categories: the recorded requests say what a step does.
const theirs = (e: Effect) => /^\{(ownerPod|personPod)\}/.test(e.at);
const EFFECTS: { id: string; label: string; match: (e: Effect) => boolean }[] = [
  { id: "delete", label: "Delete something", match: (e) => opOf(e) === "delete" && !isRule(e) },
  { id: "access", label: "Change who has access", match: (e) => opOf(e) !== "read" && isRule(e) },
  { id: "tell", label: "Tell someone", match: (e) => opOf(e) === "write" && /inbox\/(\{[^/]*)?$/.test(e.at) && !isRule(e) },
  { id: "theirs", label: "Read another person's pod", match: (e) => opOf(e) === "read" && theirs(e) },
  { id: "profile", label: "Change your profile", match: (e) => opOf(e) === "write" && e.at.startsWith("{webid}") },
  { id: "index", label: "Register in the type index", match: (e) => opOf(e) === "write" && /TypeIndex/i.test(e.at) },
];

function summary(a: Action) {
  const seen = new Map<string, { op: "write" | "delete"; what: string; n: number }>();
  for (const e of a.does) {
    const op = opOf(e);
    if (op === "read") continue;
    const what = thing(e), key = op + what, s = seen.get(key);
    if (s) s.n++;
    else seen.set(key, { op, what, n: 1 });
  }
  return [...seen.values()].sort((x, y) => x.op.localeCompare(y.op));
}

export function Compare({ all }: { all: AppActions[] }) {
  const [id, setId] = useState("delete");
  const effect = EFFECTS.find((e) => e.id === id)!;
  const rows = useMemo(
    () => all.map((a) => ({ ...a, hits: a.actions.filter((x) => x.does.some(effect.match)) })).filter((a) => a.hits.length),
    [all, effect]
  );
  return (
    <div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
        {EFFECTS.map((e) => (
          <Chip key={e.id} on={e.id === id} onClick={() => setId(e.id)}>
            {e.label}
          </Chip>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted-foreground">
        {rows.length} apps, {rows.reduce((n, r) => n + r.hits.length, 0)} steps
      </p>
      <ul className="mt-2 divide-y divide-border">
        {rows.map(({ app, pictures, hits }) => (
          <li key={app.id} className="grid grid-cols-1 gap-3 py-5 md:grid-cols-[180px_minmax(0,1fr)]">
            <Link to={`/app/${encodeURIComponent(app.id)}?tab=journey`} className="flex items-center gap-2.5 self-start font-medium hover:underline">
              <AppIcon app={app} size={28} rounded="rounded-lg" /> {app.name}
            </Link>
            <ol className="-mx-4 flex gap-5 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
              {hits.map((x, i) => (
                <li key={x.step + i} className="w-56 shrink-0">
                  <Link to={stepPath(app.id, x.step)} className="group block">
                    <span className="flex h-36 items-center justify-center overflow-hidden rounded-lg bg-secondary">
                      {x.picture ? (
                        <img src={new URL(x.picture, pictures).href} alt="" loading="lazy" className="h-full w-full object-contain" />
                      ) : (
                        <span className="text-xs text-muted-foreground">No picture</span>
                      )}
                    </span>
                    <span className="mt-2 line-clamp-2 text-sm leading-snug group-hover:underline" title={x.label}>
                      {x.label}
                    </span>
                  </Link>
                  <ul className="mt-1.5 space-y-0.5 text-xs">
                    {summary(x).map((s) => (
                      <li key={s.op + s.what} className="flex items-center gap-1.5">
                        <OpMark op={s.op} /> {s.what}
                        {s.n > 1 && <span className="text-muted-foreground">×{s.n}</span>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
    </div>
  );
}
