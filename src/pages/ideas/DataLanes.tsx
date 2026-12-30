import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { stepPath } from "@/lib/journeys";
import { opOf, thing, type AppActions, type Op } from "./data";
import { Chip, OpMark } from "./parts";

// One part of an app's journey as a score: the screens in order, and under each
// what it does to every kind of data.
export function DataLanes({ all }: { all: AppActions[] }) {
  const [appId, setAppId] = useState<string>();
  const [wanted, setPart] = useState<string>();
  const app = all.find((a) => a.app.id === appId) ?? all.find((a) => a.app.name === "Podsta") ?? all[0];
  const parts = useMemo(() => {
    const n = new Map<string, number>();
    for (const a of app?.actions ?? []) if (a.part) n.set(a.part, (n.get(a.part) ?? 0) + (a.does.some((e) => opOf(e) !== "read") ? 1 : 0));
    return [...n].filter(([, c]) => c > 0).map(([p]) => p);
  }, [app]);
  const part = wanted && parts.includes(wanted) ? wanted : parts[0];
  const { steps, lanes } = useMemo(() => {
    const steps = (app?.actions ?? []).filter((a) => a.part === part);
    const lanes = new Map<string, Map<number, Set<Op>>>();
    steps.forEach((s, i) => {
      for (const e of s.does) {
        const lane = lanes.get(thing(e)) ?? new Map<number, Set<Op>>();
        lanes.set(thing(e), lane);
        lane.set(i, (lane.get(i) ?? new Set<Op>()).add(opOf(e)));
      }
    });
    return { steps, lanes: [...lanes].sort((a, b) => b[1].size - a[1].size) };
  }, [app, part]);
  if (!app) return null;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={app.app.id} onValueChange={setAppId}>
          <SelectTrigger aria-label="App" className="h-9 w-auto max-w-full rounded-full border-border bg-background font-medium">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {all.map((a) => (
              <SelectItem key={a.app.id} value={a.app.id}>
                {a.app.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {parts.map((p) => (
          <Chip key={p} on={p === part} onClick={() => setPart(p)}>
            {p}
          </Chip>
        ))}
      </div>
      <div className="-mx-4 mt-5 overflow-x-auto px-4 md:mx-0 md:px-0">
        <table className="border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <td className="sticky left-0 z-10 min-w-28 bg-background md:min-w-40" />
              {steps.map((s, i) => (
                <th key={i} scope="col" className="w-40 min-w-40 px-2 pb-3 text-left align-bottom font-normal">
                  <Link to={stepPath(app.app.id, s.step)} className="group block">
                    <span className="flex h-24 items-center justify-center overflow-hidden rounded-md bg-secondary">
                      {s.picture && <img src={new URL(s.picture, app.pictures).href} alt="" loading="lazy" className="h-full w-full object-contain" />}
                    </span>
                    <span className="mt-1.5 line-clamp-3 h-[3.6em] text-xs leading-[1.2] group-hover:underline" title={s.label}>
                      {s.label}
                    </span>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lanes.map(([name, marks]) => (
              <tr key={name}>
                <th scope="row" className="sticky left-0 z-10 border-t border-border bg-background py-2.5 pr-3 text-left font-medium">
                  {name}
                </th>
                {steps.map((_, i) => (
                  <td key={i} className="border-t border-border px-2">
                    <span className="flex gap-1.5">{(["read", "write", "delete"] as const).map((op) => marks.get(i)?.has(op) && <OpMark key={op} op={op} />)}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
