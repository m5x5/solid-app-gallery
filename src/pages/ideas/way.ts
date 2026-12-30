import type { CompositeState, Journey, JourneyGraph, State, Transition } from "@journey-viewer/ujg-jsonld";

// How to get to a step in the app itself, from the app's journey: the shortest usual way there.

export type WayTo = {
  /** What to do, in the journey's words. */
  clicks: string[];
  /** The usual way there includes signing in. */
  login: boolean;
  /** The step is only seen when this goes wrong. */
  when?: string;
  /** The way starts at this state, not at the start of the app. */
  from?: string;
};

const SIGN_IN = /\b(sign|log) in\b|^connect (a|your)\b.*\bpod\b/i;
const isSignIn = (s: State) => s.kind === "composite" && (SIGN_IN.test(s.label) || s.children.some((j) => SIGN_IN.test(j.label)));
// "Session restored", "Still signed in": the same as signing in, only earlier.
const WAS_IN = /\bsession (is )?(restored|still)|\bsign-in restored|\bstill (signed|logged) in|^(an account is |already |saved )?(signed|logged) in|\bsaved login|\baccount is (still )?signed in/i;
const OUT = /\b(sign(ed)?|log(ged)?) ?out\b|\bdisconnect/i;
// Errors and ways back are ways too, but nobody would be sent along them.
const cost = (t: Transition) =>
  1 + (t.tags.includes("error") ? 8 : 0) + (OUT.test(t.label) ? 12 : 0) + (/\bby its address\b/.test(t.label) ? 6 : 0) + (t.tags.some((x) => x === "cancel" || x === "back" || x === "delete") ? 4 : 0) - (t.tags.includes("primary") ? 0.2 : 0);
// What happens by itself ("No session", "Folders are ready") is not something to do.
const DO = /^(?!set up already)(“|(also )?(click|tap|open|press|type|enter|choose|pick|write|fill|add|select|scroll|start|stop|change|tick|untick|drop|drag|search|look|go|work|set|switch|move|paste|put|answer|get|use|swipe|hold|draw|take|give|share|read|save|name|allow|turn|show|link|menu|edit|delete|remove|rename|create|send|upload|import|export|download|play|rate|mark|follow|invite|copy|accept|submit|confirm|leave|wait|create|scan|record|track|write|the button|double-click|right-click|in the menu|another menu item|app bar|side bar|profile picture|picture at|own name|comments|(red )?bin|skip|card|button|tab|three dots|pencil|pen|starter pack|bell|arrow|like|host one|point at)\b|[+⋮⊕])/i;

// Only what to do: "“Create”: the list is sent to the pod" says it before the colon.
const short = (label: string) => {
  let quoted = 0;
  for (let i = 0; i < label.length; i++) {
    if (label[i] === "“") quoted++;
    else if (label[i] === "”") quoted--;
    else if (!quoted && /^(: |; | \(|, and the pod|, for example)/.test(label.slice(i, i + 13))) return label.slice(0, i);
  }
  return label;
};

type Place = { journey: Journey; state: State; above?: { at: Place; flow: CompositeState } };
const keyOf = (p: Place): string => `${p.above ? `${keyOf(p.above.at)} ` : ""}${p.state.id}`;
const depth = (p: Place): number => (p.above ? 1 + depth(p.above.at) : 0);

/** `screens`: states whose own address is known. A step in the same part of the app is reached from there. */
export function wayTo(graph: JourneyGraph, step: string, screens: string[] = []): WayTo | undefined {
  const way = search(graph, step), login = !!way?.clicks.includes(SIGNED_IN);
  const near = graph.journeys
    .filter((j) => j.states.some((s) => s.id === step))
    .flatMap((j) => screens.flatMap((id) => { const s = j.states.find((x) => x.id === id), found = s && search(graph, step, { journey: j, state: s }); return found ? [{ from: id, ...found }] : []; }))
    .sort((a, b) => a.cost - b.cost)[0];
  // Not by way of an error, a way back or a sign-out.
  if (near && near.cost < 8) return { clicks: near.clicks, when: near.when, login, from: near.from };
  return way && { clicks: way.clicks, when: way.when, login };
}

function search(graph: JourneyGraph, step: string, from?: Place): { clicks: string[]; cost: number; when?: string } | undefined {
  type Node = { p: Place; cost: number; clicks: string[]; when?: string };
  const start = graph.roots[0] ?? graph.journeys[0], best = new Map<string, number>(), open: Node[] = [];
  const put = (p: Place, c: number, clicks: string[], when?: string) => {
    const key = keyOf(p);
    if ((best.get(key) ?? Infinity) <= c || depth(p) > 5) return;
    best.set(key, c);
    open.push({ p, cost: c, clicks, when });
  };
  const enter = (journey: Journey, above: Place["above"], entry: string | undefined, c: number, clicks: string[]) => {
    const e = journey.entries.find((x) => x.id === (entry ?? journey.defaultEntry)) ?? (entry ? undefined : journey.entries[0]);
    const state = e && journey.states.find((s) => s.id === e.target);
    if (state) put({ journey, state, above }, c, clicks);
  };
  const signedIn = (clicks: string[]) => (clicks.includes(SIGNED_IN) ? clicks : [...clicks, SIGNED_IN]);
  const follow = (p: Place, t: Transition, c: number, clicks: string[], quiet = false) => {
    const said = quiet ? clicks : WAS_IN.test(t.label) || /^(log|sign) in\b/i.test(t.label) ? signedIn(clicks) : DO.test(t.label) ? [...clicks, short(t.label)] : clicks;
    const next = c + cost(t), state = p.journey.states.find((s) => s.id === t.to);
    if (state?.kind === "composite" && t.toEntry && state.id !== step && !isSignIn(state)) {
      for (const child of state.children) if (child.entries.some((e) => e.id === t.toEntry)) enter(child, { at: { ...p, state }, flow: state }, t.toEntry, next, said);
    } else if (state) put({ ...p, state }, next, said, said === clicks && t.tags.includes("error") ? short(t.label) : undefined);
    else if (p.above) {
      // An exit: go on in the part above, along the way that starts with this exit.
      const { at, flow } = p.above;
      for (const u of at.journey.transitions) if (u.from === flow.id && (!u.fromExit || u.fromExit === t.to)) follow(at, u, next - 1, said);
    }
  };

  if (from) put(from, 0, []);
  // Every way to open the app counts, the usual one first.
  else for (const e of start.entries) enter(start, undefined, e.id, e.id === start.defaultEntry ? 0 : 5, []);
  while (open.length) {
    const i = open.reduce((m, n, k) => (n.cost < open[m].cost ? k : m), 0), { p, cost: c, clicks, when } = open.splice(i, 1)[0];
    if (best.get(keyOf(p))! < c) continue;
    if (p.state.id === step) return { clicks, cost: c, when };
    if (p.state.kind === "composite") {
      if (isSignIn(p.state)) {
        // Signing in is one thing to do, whatever the provider's pages look like.
        for (const t of p.journey.transitions) if (t.from === p.state.id && !t.tags.some((x) => x === "cancel" || x === "error")) follow(p, t, c, signedIn(clicks), true);
      }
      for (const child of p.state.children) {
        enter(child, { at: p, flow: p.state }, undefined, c, clicks);
        for (const e of child.entries) enter(child, { at: p, flow: p.state }, e.id, c + 1.5, clicks);
      }
      if (p.state.children.length) continue;
    }
    for (const t of p.journey.transitions) if (t.from === p.state.id) follow(p, t, c, clicks);
  }
  return undefined;
}
const SIGNED_IN = "Sign in";
