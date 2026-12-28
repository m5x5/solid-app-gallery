import type { ViewerInspectorPanel, ViewerNodeContext } from "@journey-viewer/viewer";
import { PodShapeDetails } from "@/components/PodShapeDetails";
import type { PodRequest, PodRequests } from "@/lib/pod-requests";

// "Requests to the pod" in the journey viewer's inspector: what the selected
// step asks for by itself, then what each action that leaves it sends.

type Group = { id: string; label?: string; requests: readonly PodRequest[] };

function groupsFor({ byNode }: PodRequests, { journey, node }: ViewerNodeContext): Group[] {
  const own = byNode.get(node.id);
  return [
    ...(own ? [{ id: node.id, requests: own }] : []),
    ...journey.transitions.flatMap((t) => {
      const requests = t.from === node.id ? byNode.get(t.id) : undefined;
      return requests ? [{ id: t.id, label: t.label, requests }] : [];
    }),
  ];
}

/** The data on the selected step's screen: types first, then their properties. */
export function shownDataPanel({ shown }: PodRequests): ViewerInspectorPanel {
  return {
    id: "shown-data",
    title: "Data on this screen",
    matches: ({ node }) => shown.has(node.id),
    Component: ({ node }) => {
      const terms = shown.get(node.id) ?? [];
      const groups = [
        { label: "Shown", terms: terms.filter((t) => !t.edits) },
        { label: "Can be changed here", terms: terms.filter((t) => t.edits) },
      ];
      return (
        <div className="min-w-0 space-y-3">
          {groups.map(
            (g) =>
              g.terms.length > 0 && (
                <div key={g.label}>
                  <p className="mb-1 text-xs text-muted-foreground">{g.label}</p>
                  <ul className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs">
                    {g.terms.map((t) => (
                      <li key={t.term} className={t.isClass ? "font-semibold" : undefined}>
                        {t.term}
                      </li>
                    ))}
                  </ul>
                </div>
              )
          )}
        </div>
      );
    },
  };
}

export function podRequestsPanel(requests: PodRequests): ViewerInspectorPanel {
  return {
    id: "pod-requests",
    title: "Requests to the pod",
    matches: (context) => groupsFor(requests, context).length > 0,
    Component: (context) => (
      <div className="min-w-0 space-y-4">
        {groupsFor(requests, context).map((g) => (
          <div key={g.id}>
            <p className="mb-1.5 text-xs text-muted-foreground">{g.label ?? "On this step"}</p>
            <ol className="space-y-3">
              {g.requests.map((r, i) => {
                const shape = r.shape ? requests.shapes.get(r.shape) : undefined;
                return (
                  <li key={i} className="space-y-1">
                    <p className="font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">
                      <span className="font-semibold">{r.method}</span> {r.location}
                    </p>
                    <p className="text-xs">
                      {r.why}{" "}
                      {r.source && (
                        <a className="text-muted-foreground underline underline-offset-2 hover:text-foreground" href={r.source} target="_blank" rel="noreferrer">
                          Code
                        </a>
                      )}
                    </p>
                    {shape && <PodShapeDetails shape={shape} shapes={requests.shapes} />}
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </div>
    ),
  };
}
