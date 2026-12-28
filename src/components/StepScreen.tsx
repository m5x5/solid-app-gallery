import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Maximize2, MessageCircle, Minimize2, Route, Scan, X } from "lucide-react";
import { getScreens, useViewer, type ViewerInspectorPanel, type ViewerNodeContext, type ViewerTarget } from "@journey-viewer/viewer";
import type { Journey, State } from "@journey-viewer/ujg-jsonld";
import { AppIcon } from "@/components/AppIcon";
import { StepComments } from "@/components/StepComments";
import { useFormFactors } from "@/lib/use-form-factor";
import type { App } from "@/lib/apps";
import { cn } from "@/lib/utils";

type Panel = "comments" | "data" | "steps";

const chrome = "flex h-9 w-9 items-center justify-center rounded-full bg-foreground/10 text-foreground hover:bg-foreground/20";

/** A step's screenshot in close-up, laid out like a screen's own page (pages/ScreenDetail): the picture on the left, comments
 *  and data on the right. The viewer opens its own dialog for a picture and has no way to replace it, so this fills that
 *  dialog; journey-panel.css hides what the viewer puts there. */
export function StepScreen({ app, panels, counts }: { app: App; panels: readonly ViewerInspectorPanel[]; counts: ReadonlyMap<string, number> }) {
  const { state } = useViewer();
  const open = state.disclosure.snapshot.lightbox !== null;
  const anchor = useRef<HTMLSpanElement>(null);
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  useLayoutEffect(() => {
    setDialog(open ? (anchor.current?.closest(".journey-panel")?.querySelector<HTMLDialogElement>("dialog[aria-label='Screenshot viewer']") ?? null) : null);
  }, [open]);
  return (
    <>
      <span ref={anchor} hidden />
      {open && dialog && createPortal(<Detail app={app} panels={panels} counts={counts} dialog={dialog} />, dialog)}
    </>
  );
}

function Detail({ app, panels, counts, dialog }: { app: App; panels: readonly ViewerInspectorPanel[]; counts: ReadonlyMap<string, number>; dialog: HTMLDialogElement }) {
  const { graph, screenshots, state, dispatch } = useViewer();
  const { target, surfaceId } = state.disclosure.snapshot.lightbox!;
  const { selection, occurrence } = target;
  const [panel, setPanel] = useState<Panel>("comments");
  const [showPanel, setShowPanel] = useState(false); // phones: a sheet, opened by the button
  const [original, setOriginal] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  const screens = getScreens(graph, screenshots).filter((s) => s.source);
  const index = screens.findIndex(
    (s) => s.surface.id === surfaceId && s.target.selection.nodeId === selection.nodeId && JSON.stringify(s.target.occurrence) === JSON.stringify(occurrence)
  );
  const image = screenshots[surfaceId];
  const journey = graph.journeys.find((j) => j.id === selection.journeyId);
  const node = journey?.states.find((s) => s.id === selection.nodeId);
  const desktop = useFormFactors(image ? [image] : [])[image ?? ""] === "desktop";

  const close = () => dispatch({ type: "closeScreen" });
  const go = (direction: -1 | 1) => dispatch({ type: "stepScreen", direction });
  const keys = useRef({ go });
  keys.current = { go };

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (t instanceof Element && t.closest("input, textarea, [data-original]"))) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        keys.current.go(e.key === "ArrowLeft" ? -1 : 1);
      }
    };
    dialog.addEventListener("keydown", onKey);
    // The page behind must not scroll along.
    const before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      dialog.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = before;
    };
  }, [dialog]);

  if (!journey || !node) return null;
  const context: ViewerNodeContext = { graph, journey, node, selection, occurrence };
  const dataPanels = panels.filter((p) => p.matches(context));
  const commentCount = counts.get(node.id) ?? 0;
  const tabs: { key: Panel; label: string; Icon: typeof Scan; count?: number }[] = [
    { key: "comments", label: "Comments", Icon: MessageCircle, count: commentCount },
    ...(dataPanels.length ? [{ key: "data" as const, label: "Data", Icon: Scan }] : []),
    { key: "steps", label: "Steps", Icon: Route },
  ];
  const shown = tabs.some((t) => t.key === panel) ? panel : "comments";
  const openStep = (to: ViewerTarget) => {
    const next = screens.find((s) => s.target.selection.nodeId === to.selection.nodeId && JSON.stringify(s.target.occurrence) === JSON.stringify(to.occurrence));
    if (next) dispatch({ type: "openScreen", target: next.target, surfaceId: next.surface.id });
    else {
      dispatch({ type: "closeScreen" });
      dispatch({ type: "navigate", target: to, reveal: true });
    }
  };

  return (
    <div className="flex h-full flex-col text-foreground md:flex-row">
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-4 px-5 py-4">
          <div className="flex min-w-0 items-start gap-2.5">
            <AppIcon app={app} size={32} rounded="rounded-lg" />
            <div className="min-w-0">
              <h2 className="line-clamp-2 font-semibold leading-snug" title={node.label}>
                {node.label}
              </h2>
              <p className="truncate text-sm text-muted-foreground">
                {app.name} · {journey.label}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {image && (
              <button type="button" className={chrome} onClick={() => setOriginal((v) => !v)} aria-pressed={original} aria-label={original ? "Fit to the window" : "Original size"} title={original ? "Fit to the window" : "Original size"}>
                {original ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            )}
            <button ref={closeRef} type="button" className={chrome} onClick={close} aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center px-6 pb-6 md:px-20">
          {screens.length > 1 && !original && (
            <>
              <button type="button" onClick={() => go(-1)} aria-label="Previous screen" className={cn(chrome, "absolute left-3 top-1/2 z-10 h-11 w-11 -translate-y-1/2 md:left-6")}>
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button type="button" onClick={() => go(1)} aria-label="Next screen" className={cn(chrome, "absolute right-3 top-1/2 z-10 h-11 w-11 -translate-y-1/2 md:right-6")}>
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}
          {original && image ? (
            <div data-original tabIndex={0} aria-label="Screenshot in original size" className="h-full w-full overflow-auto rounded-xl ring-1 ring-border">
              <img src={image} alt={node.label} className="max-w-none" />
            </div>
          ) : (
            <img
              src={image}
              alt={node.label}
              className={cn("max-h-full min-h-0 max-w-full object-contain ring-1 ring-border", desktop ? "rounded-xl" : "rounded-[1.6rem]")}
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-6 pb-5 text-sm text-muted-foreground">
          <button
            type="button"
            onClick={() => setShowPanel(true)}
            className="flex h-10 items-center gap-2 rounded-full border border-border px-4 font-semibold text-foreground hover:bg-accent md:hidden"
          >
            <MessageCircle className="h-4 w-4" /> Comments and details{commentCount > 0 && ` (${commentCount})`}
          </button>
          <span className="ml-auto tabular-nums">{index >= 0 && `Screen ${index + 1} / ${screens.length}`}</span>
        </div>
      </div>

      {showPanel && <div className="fixed inset-0 z-20 bg-black/40 md:hidden" onClick={() => setShowPanel(false)} aria-hidden="true" />}
      <aside
        className={cn(
          "min-h-0 flex-col bg-card md:flex md:w-[360px] md:flex-none md:border-l md:border-border",
          showPanel
            ? "fixed inset-x-0 bottom-0 z-30 flex h-[75vh] rounded-t-2xl border-t border-border pb-[env(safe-area-inset-bottom)] shadow-2xl md:static md:z-auto md:h-auto md:rounded-none md:border-t-0 md:pb-0 md:shadow-none"
            : "hidden"
        )}
      >
        <div className="flex shrink-0 gap-1 border-b border-border px-3 pt-2">
          {tabs.map(({ key, label, Icon, count }) => (
            <button
              key={key}
              type="button"
              onClick={() => setPanel(key)}
              aria-pressed={shown === key}
              className={cn(
                "relative flex items-center gap-1.5 px-2.5 py-2 text-sm font-medium transition-colors",
                shown === key ? "text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
              {!!count && <span className="text-xs text-muted-foreground">{count}</span>}
            </button>
          ))}
          <button type="button" className="ml-auto p-2 text-muted-foreground md:hidden" onClick={() => setShowPanel(false)} aria-label="Close details">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1">
          {shown === "comments" ? (
            <StepComments key={node.id} app={app} stepId={node.id} image={image} />
          ) : (
            <div className="h-full space-y-6 overflow-y-auto p-5">
              {shown === "data"
                ? dataPanels.map(({ id, title, Component }) => (
                    <section key={id}>
                      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
                      <Component {...context} level={4} />
                    </section>
                  ))
                : <Neighbours journey={journey} node={node} target={target} onOpen={openStep} />}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

// The steps before and after this one, with the action that leads there.
function Neighbours({ journey, node, target, onOpen }: { journey: Journey; node: State; target: ViewerTarget; onOpen: (to: ViewerTarget) => void }) {
  const label = (id: string) => [...journey.states, ...journey.exits, ...journey.entries].find((n) => n.id === id)?.label ?? id;
  const group = (title: string, icon: ReactNode, rows: { id: string; action: string; other: string }[]) =>
    rows.length > 0 && (
      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
          {icon} {title}
        </h3>
        <ul className="-mx-2">
          {rows.map((r) => {
            const isStep = journey.states.some((s) => s.id === r.other);
            const text = (
              <>
                <span className="block text-sm">{label(r.other)}</span>
                <span className="block text-xs text-muted-foreground">{r.action}</span>
              </>
            );
            return (
              <li key={r.id}>
                {isStep && r.other !== node.id ? (
                  <button
                    type="button"
                    className="w-full rounded-lg px-2 py-2 text-left hover:bg-accent"
                    onClick={() => onOpen({ selection: { kind: "state", journeyId: journey.id, nodeId: r.other }, occurrence: target.occurrence })}
                  >
                    {text}
                  </button>
                ) : (
                  <div className="px-2 py-2">{text}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    );
  const before = journey.transitions.filter((t) => t.to === node.id).map((t) => ({ id: t.id, action: t.label, other: t.from }));
  const after = journey.transitions.filter((t) => t.from === node.id).map((t) => ({ id: t.id, action: t.label, other: t.to }));
  if (!before.length && !after.length) return <p className="text-sm text-muted-foreground">No other steps lead here or on from here.</p>;
  return (
    <>
      {group("Before", <ArrowLeft className="h-4 w-4" />, before)}
      {group("Next", <ArrowRight className="h-4 w-4" />, after)}
    </>
  );
}
