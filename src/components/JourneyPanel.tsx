import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { FlowKey, StateRow } from "@journey-viewer/design-system";
import {
  ExpandCollapse,
  FlowPlacement,
  FlowRoots,
  FlowSettings,
  FlowZoom,
  GraphSearch,
  ResetView,
  TouchpointFilter,
  TreeLayout,
  Viewer,
  ViewerBar,
  ViewerMain,
  ViewSwitch,
  WhenTreeLayout,
  WhenView,
  countMappedScreens,
  flowView,
  getScreens,
  getViewerSummary,
  treeView,
  type ViewerExtensions,
  type ViewerOccurrence,
  type ViewerProps,
  type ViewerTarget,
} from "@journey-viewer/viewer";
import type { Journey, JourneyGraph, State } from "@journey-viewer/ujg-jsonld";
import "@journey-viewer/design-system/styles.css";
import "@journey-viewer/viewer/styles.css";
import "./journey-panel.css";
import { loadJourney, type AppJourney } from "@/lib/journeys";
import type { PodRequests } from "@/lib/pod-requests";
import { podRequestsPanel, shownDataPanel } from "./PodRequestsPanel";
import { StepComments } from "./StepComments";
import { StepScreen } from "./StepScreen";
import { commentKey, loadPublicCommentCounts } from "@/lib/solid-data";
import type { App } from "@/lib/apps";

// The journey viewer's own pieces (@journey-viewer/viewer) without its app
// shell: the app page already has the title, icon and links, so only the
// controls and the graph are shown. Its design tokens are mapped onto the
// gallery's in journey-panel.css. Loaded lazily, on the first visit to the tab.

type ViewerInitialCommand = NonNullable<ViewerProps["initialCommands"]>[number];

const VIEWS = [
  treeView,
  flowView({
    commands: (
      <>
        <FlowPlacement />
        <FlowZoom />
        <FlowRoots />
        <FlowKey />
      </>
    ),
  }),
];

// A step that opens a journey of the same name says it once, not twice. The
// tree has an extension point for that; the flow's cards have none, so theirs
// are marked after rendering and hidden in the CSS.
const sameName = (s: State) => s.kind === "composite" && s.children.map((c) => c.label).join(" · ") === s.label;
function markSameNames(panel: HTMLDivElement | null) {
  if (!panel) return;
  // The cards set their text line by line, without the space at a break.
  const words = (e?: Element | null) => e?.textContent?.replace(/\s+/g, "");
  const mark = () => {
    for (const second of panel.querySelectorAll<HTMLElement>('[data-flow-key] [class*="_caption_"]')) {
      const first = second.closest("button")?.querySelectorAll('[class*="_title_"]') ?? [];
      const same = words(second) === [...first].map(words).join("");
      if (second.hasAttribute("data-same-name") !== same) second.toggleAttribute("data-same-name", same);
    }
  };
  const seen = new MutationObserver(mark);
  seen.observe(panel, { childList: true, subtree: true, characterData: true });
  mark();
  return () => seen.disconnect();
}
const dataPanelsFor = (requests?: PodRequests) => (requests ? [shownDataPanel(requests), podRequestsPanel(requests)] : []);
const extensionsFor = (app: App, counts: ReadonlyMap<string, number>, screenshots: Record<string, string>, requests?: PodRequests): ViewerExtensions => ({
  inspectorPanels: [
    {
      id: "comments",
      title: "Comments",
      matches: ({ selection }) => selection.kind === "state",
      Component: ({ node }) => <StepComments key={node.id} app={app} stepId={node.id} image={screenshots[`${node.id}-surface`]} embedded />,
    },
    ...dataPanelsFor(requests),
  ],
  stateOverrides: [
    {
      id: "gallery-row",
      matches: ({ node }) => sameName(node) || counts.has(node.id),
      Component: ({ context: { node }, row: { description, actions, ...row } }) => (
        <StateRow
          {...row}
          {...(description && !sameName(node) ? { description } : {})}
          actions={
            counts.has(node.id) ? (
              <>
                <span className="inline-flex items-center gap-1 text-xs tabular-nums text-muted-foreground" title="Comments">
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {counts.get(node.id)}
                  <span className="sr-only"> comments</span>
                </span>
                {actions}
              </>
            ) : (
              actions
            )
          }
        />
      ),
    },
  ],
});

// Same rule as index.css: a .light/.dark class wins, otherwise the OS decides.
const DARK = "(prefers-color-scheme: dark)";
const isDark = () => {
  const c = document.documentElement.classList;
  return c.contains("dark") || (!c.contains("light") && matchMedia(DARK).matches);
};
function subscribe(onChange: () => void) {
  const mq = matchMedia(DARK);
  mq.addEventListener("change", onChange);
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => {
    mq.removeEventListener("change", onChange);
    mo.disconnect();
  };
}

// The first place in the journey where a step occurs, as the viewer addresses it.
function openAt({ graph, screenshots }: AppJourney, step?: string | null, openScreen?: boolean): ViewerInitialCommand[] {
  if (!step) return [];
  const find = (journey: Journey, occurrence: ViewerOccurrence, path: readonly string[]): ViewerTarget | undefined => {
    if (path.includes(journey.id)) return;
    if (journey.states.some((s) => s.id === step))
      return { selection: { kind: "state", journeyId: journey.id, nodeId: step }, occurrence };
    for (const [stateIndex, s] of journey.states.entries()) {
      if (s.kind !== "composite") continue;
      for (const [childIndex, child] of s.children.entries()) {
        const steps = [...occurrence.steps, { stateIndex, childIndex }];
        const hit = find(child, { ...occurrence, steps }, [...path, journey.id]);
        if (hit) return hit;
      }
    }
  };
  for (const root of graph.roots) {
    const target = find(root, { startJourneyId: root.id, steps: [] }, []);
    if (!target) continue;
    const screen = openScreen && getScreens(graph, screenshots).find((s) => s.source && s.target.selection.nodeId === step);
    return [{ type: "navigate", target, reveal: true }, ...(screen ? [{ type: "openScreen" as const, target: screen.target, surfaceId: screen.surface.id }] : [])];
  }
  return [];
}

export default function JourneyPanel({
  app,
  url,
  step,
  openScreen,
}: {
  app: App;
  url: string;
  step?: string | null;
  /** Show the step's picture right away (a link to a comment). */
  openScreen?: boolean;
}) {
  const [state, setState] = useState<{ journey?: AppJourney; error?: string }>({});
  const dark = useSyncExternalStore(subscribe, isDark);
  useEffect(() => {
    let alive = true;
    setState({});
    loadJourney(url).then(
      (journey) => alive && setState({ journey }),
      (err) => alive && setState({ error: (err as Error).message })
    );
    return () => {
      alive = false;
    };
  }, [url]);

  const { journey, error } = state;
  // Public comments per step, by commentKey().
  const [commentCounts, setCommentCounts] = useState<ReadonlyMap<string, number>>(new Map());
  useEffect(() => {
    if (!journey) return;
    let alive = true;
    const steps = new Set(journey.graph.states.map((s) => commentKey(s.id)));
    loadPublicCommentCounts((key) => steps.has(key)).then((m) => alive && setCommentCounts(m));
    return () => {
      alive = false;
    };
  }, [journey]);
  const stepCounts = useMemo(() => {
    const out = new Map<string, number>();
    for (const s of journey?.graph.states ?? []) {
      const n = commentCounts.get(commentKey(s.id));
      if (n) out.set(s.id, n);
    }
    return out;
  }, [journey, commentCounts]);
  const extensions = useMemo(() => extensionsFor(app, stepCounts, journey?.screenshots ?? {}, journey?.requests), [app, stepCounts, journey]);
  const dataPanels = useMemo(() => dataPanelsFor(journey?.requests), [journey]);
  const initialCommands = useMemo(() => (journey ? openAt(journey, step, openScreen) : []), [journey, step, openScreen]);
  const counts = useMemo(() => {
    if (!journey) return "";
    const s = getViewerSummary(journey.graph);
    const n = countMappedScreens(journey.graph, journey.screenshots);
    return [`${s.journeys} journeys`, `${s.states} steps`, `${s.transitions} transitions`, ...(n ? [`${n} screens`] : [])].join(" · ");
  }, [journey]);

  if (error) return <p className="text-sm text-muted-foreground">The user journey couldn't be loaded. {error}</p>;
  if (!journey)
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading the user journey…
      </div>
    );
  return (
    <div
      className="journey-panel"
      ref={markSameNames}
      data-jv-theme={dark ? "dark" : "light"}
    >
      <p className="mb-3 text-sm text-muted-foreground">{counts}</p>
      <FlowSettings>
        <Viewer key={step ?? ""} initialCommands={initialCommands} graph={journey.graph} screenshots={journey.screenshots} views={VIEWS} extensions={extensions} level={3}>
          <ViewerBar>
            <ViewSwitch />
            <WhenView id="tree">
              <TreeLayout />
              <WhenTreeLayout mode="tree">
                <ExpandCollapse />
              </WhenTreeLayout>
            </WhenView>
            <WhenView id="flow">
              <ExpandCollapse />
            </WhenView>
            <TouchpointFilter />
            <GraphSearch>
              <ResetView />
            </GraphSearch>
          </ViewerBar>
          <ViewerMain />
          <StepScreen app={app} panels={dataPanels} counts={stepCounts} />
        </Viewer>
      </FlowSettings>
    </div>
  );
}
