import { useMemo } from "react";
import { Link } from "react-router-dom";
import { PodShapeDetails } from "@/components/PodShapeDetails";
import { podLocations, type AppPodRequests, type PodLocation } from "@/lib/pod-requests";

// Every place in the pod the app touches, in one table: what the journey tab
// shows step by step, turned around to answer "who reads or changes this file?".

const VERBS = [
  { key: "read", label: "Read" },
  { key: "write", label: "Written" },
  { key: "delete", label: "Deleted" },
] as const;

export function PodInteractions({ data, appName, className }: { data: AppPodRequests; appName: string; className?: string }) {
  const groups = useMemo(() => podLocations(data), [data]);
  const total = groups.reduce((n, g) => n + g.locations.length, 0);
  return (
    <section className={className}>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">In the pod</h2>
        <span className="text-sm text-muted-foreground">
          {total} places, {[...data.requests.byNode.values()].reduce((n, r) => n + r.length, 0)} requests
        </span>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        Everything {appName} reads, writes and deletes, by place. Open one to see when it happens.
      </p>
      {groups.map((g) => (
        <div key={g.label} className="mb-6 last:mb-0">
          <div className="flex items-baseline gap-3 border-b border-border pb-2 text-xs text-muted-foreground">
            <h3 className="flex-1 font-medium">{g.label}</h3>
            {VERBS.map((v) => (
              <span key={v.key} className="w-14 text-right max-sm:hidden">
                {v.label}
              </span>
            ))}
          </div>
          {g.locations.map((l) => (
            <Location key={l.location} location={l} data={data} />
          ))}
        </div>
      ))}
    </section>
  );
}

function Location({ location: l, data }: { location: PodLocation; data: AppPodRequests }) {
  const shapes = l.shapes.flatMap((s) => data.requests.shapes.get(s) ?? []);
  return (
    <details className="group border-b border-border">
      <summary className="flex cursor-pointer list-none items-baseline gap-x-3 gap-y-1 py-2.5 hover:bg-accent/50 max-sm:flex-wrap [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 max-sm:basis-full">
          <span className="break-all font-mono text-[13px]">{l.location}</span>
          {shapes.length > 0 && (
            <span className="text-xs text-muted-foreground max-sm:block sm:ml-2">{shapes.map((s) => s.name).join(", ")}</span>
          )}
        </span>
        {VERBS.map((v) => (
          <span key={v.key} className="w-14 text-right text-sm tabular-nums max-sm:w-auto max-sm:text-xs">
            {l[v.key].length > 0 && (
              <>
                <span className="text-muted-foreground sm:sr-only">{v.label} </span>
                {l[v.key].length}×
              </>
            )}
          </span>
        ))}
      </summary>
      <div className="space-y-4 pb-5 pl-0 pt-1 sm:pl-4">
        {VERBS.filter((v) => l[v.key].length > 0).map((v) => (
          <div key={v.key}>
            <h4 className="mb-1.5 text-xs font-medium text-muted-foreground">{v.label}</h4>
            <ul className="space-y-2">
              {l[v.key].map((u, i) => (
                <li key={i} className="max-w-3xl text-sm">
                  <Link
                    to={{ search: `?tab=journey&step=${encodeURIComponent(u.step)}` }}
                    className="font-medium underline-offset-2 hover:underline"
                  >
                    {u.label}
                  </Link>
                  <p className="text-muted-foreground">
                    {u.request.why}{" "}
                    {u.request.source && (
                      <a className="underline underline-offset-2 hover:text-foreground" href={u.request.source} target="_blank" rel="noreferrer">
                        Code
                      </a>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {shapes.map((s) => (
          <PodShapeDetails key={s.id} shape={s} shapes={data.requests.shapes} />
        ))}
      </div>
    </details>
  );
}
