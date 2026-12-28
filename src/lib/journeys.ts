import { useEffect, useState } from "react";
import { Parser, Store } from "n3";
import { detectUjgVersion, projectJourneyGraph, type JourneyGraph } from "@journey-viewer/ujg-jsonld";
import { JOURNEYS_BASE } from "@/config";
import { parsePodRequests, type AppPodRequests, type PodRequests } from "./pod-requests";

// User journeys of the gallery's apps: User Journey Graph documents in a pod
// folder. Its index.ttl says which app each one is about (schema:about is the
// app's catalog IRI), so the catalog itself needs no second copy of the link.
const SCHEMA = "http://schema.org/";

export type AppJourney = {
  url: string;
  graph: JourneyGraph;
  /** Surface ID → image URL. */
  screenshots: Record<string, string>;
  /** What the app asks the pod for at each step, when somebody has written it down. */
  requests?: PodRequests;
};

let index: Promise<Map<string, string>> | undefined;
function journeyIndex(): Promise<Map<string, string>> {
  index ??= (async () => {
    const url = `${JOURNEYS_BASE}index.ttl`;
    const res = await fetch(url, { headers: { Accept: "text/turtle" } });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const store = new Store(new Parser({ baseIRI: url }).parse(await res.text()));
    return new Map(
      store
        .getQuads(null, SCHEMA + "about", null, null)
        .filter((q) => /\.ujg\.json(ld)?$/.test(q.subject.value))
        .map((q) => [q.object.value, q.subject.value])
    );
  })().catch((err) => {
    index = undefined; // try again on the next app page
    throw err;
  });
  return index;
}

/** The address of the app's journey document, or undefined while unknown or when it has none. */
export function useJourneyUrl(appId?: string): string | undefined {
  const [found, setFound] = useState<{ id: string; url?: string }>();
  useEffect(() => {
    if (!JOURNEYS_BASE || !appId) return;
    let alive = true;
    // Without the index the page is the same as for an app without a journey.
    journeyIndex().then((m) => alive && setFound({ id: appId, url: m.get(appId) }), () => {});
    return () => {
      alive = false;
    };
  }, [appId]);
  return found && found.id === appId ? found.url : undefined;
}

const journeys = new Map<string, Promise<AppJourney>>();
/** Loaded once per address: the Data and User journey tabs read the same one. */
export function loadJourney(url: string): Promise<AppJourney> {
  let journey = journeys.get(url);
  if (!journey) {
    journey = fetchJourney(url);
    journeys.set(url, journey);
    journey.catch(() => journeys.delete(url)); // try again next time
  }
  return journey;
}

/** The app's requests to the pod, once its journey has loaded and has any. */
export function usePodRequests(url?: string): AppPodRequests | undefined {
  const [found, setFound] = useState<{ url: string; data?: AppPodRequests }>();
  useEffect(() => {
    if (!url) return;
    let alive = true;
    loadJourney(url).then(
      ({ graph, requests }) => alive && setFound({ url, data: requests && { graph, requests } }),
      () => {}
    );
    return () => {
      alive = false;
    };
  }, [url]);
  return found && found.url === url ? found.data : undefined;
}

async function fetchJourney(url: string): Promise<AppJourney> {
  const mapUrl = url.replace(/\.ujg\.json(ld)?$/, ".screenshots.json");
  const requestsUrl = url.replace(/\.ujg\.json(ld)?$/, ".requests.ttl");
  const [doc, map, requests] = await Promise.all([
    fetch(url).then((r) => {
      if (!r.ok) throw new Error(`The journey answered with status ${r.status}.`);
      return r.json();
    }),
    // The pictures are optional: a journey without them is still readable.
    fetch(mapUrl).then((r) => (r.ok ? r.json() : {})) as Promise<Record<string, string>>,
    // Optional too, and a mistake in it must not take the journey down with it.
    fetch(requestsUrl, { headers: { Accept: "text/turtle" } })
      .then(async (r) => (r.ok ? parsePodRequests(await r.text(), requestsUrl) : undefined))
      .catch(() => undefined),
  ]);
  if (detectUjgVersion(doc).kind === "unsupported") throw new Error("This journey uses a format the viewer can't read.");
  return {
    url,
    requests,
    graph: projectJourneyGraph(doc),
    screenshots: Object.fromEntries(Object.entries(map).map(([id, path]) => [id, new URL(path, mapUrl).href])),
  };
}

// --- Comments on steps ---
// A comment on a step targets the step's own IRI (urn:ujg:<document>:<step>),
// so it stays with the step wherever the journey is shown.

/** The address of a step on the app's page, optionally at one comment. */
export const stepPath = (appId: string, stepId: string, commentId?: string) =>
  `/app/${encodeURIComponent(appId)}?tab=journey&step=${encodeURIComponent(stepId)}${commentId ? `&c=${encodeURIComponent(commentId)}` : ""}`;

export const isStepId = (id: string) => id.startsWith("urn:ujg:");

/** Finds the app a step belongs to: its document's name is part of the step's IRI. */
export async function loadStepApps(): Promise<(stepId: string) => string | undefined> {
  if (!JOURNEYS_BASE) return () => undefined;
  const apps = new Map([...(await journeyIndex())].map(([appId, url]) => [url.split("/").pop()!.replace(/\.ujg\.json(ld)?$/, ""), appId]));
  return (stepId) => apps.get(stepId.split(":")[2]);
}
