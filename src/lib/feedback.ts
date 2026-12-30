import { registerAdapter } from "feedback-tracker/react";
import { currentWebId, solidFetch } from "./solid-auth";

// Sends what visitors write in the feedback form to the feedback inbox in the gallery owner's pod, in the same form
// as mpeters.dev does (a W3C Web Annotation in an as:Create). Everyone may add to the inbox, only the owner can read it.
export const FEEDBACK_INBOX = "https://pod.mpeters.dev/michael/feedback-inbox/";

type Payload = {
  type: string;
  message: string;
  email?: string;
  screenshot?: Blob;
  target?: object;
  meta?: { url?: string; userAgent?: string; locale?: string; timestamp?: string };
};

// Spelled out, so that readers have nothing to fetch.
const CONTEXT = {
  as: 'https://www.w3.org/ns/activitystreams#',
  oa: 'http://www.w3.org/ns/oa#',
  dcterms: 'http://purl.org/dc/terms/',
  schema: 'http://schema.org/',
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
  id: '@id',
  type: '@type',
  Create: 'as:Create',
  Note: 'as:Note',
  Image: 'as:Image',
  Annotation: 'oa:Annotation',
  TextualBody: 'oa:TextualBody',
  SpecificResource: 'oa:SpecificResource',
  XPathSelector: 'oa:XPathSelector',
  CssSelector: 'oa:CssSelector',
  FragmentSelector: 'oa:FragmentSelector',
  TextQuoteSelector: 'oa:TextQuoteSelector',
  TextPositionSelector: 'oa:TextPositionSelector',
  commenting: 'oa:commenting',
  actor: { '@id': 'as:actor', '@type': '@id' },
  object: { '@id': 'as:object' },
  published: { '@id': 'as:published', '@type': 'xsd:dateTime' },
  name: 'as:name',
  summary: 'as:summary',
  content: 'as:content',
  attributedTo: { '@id': 'as:attributedTo', '@type': '@id' },
  image: { '@id': 'as:image' },
  url: { '@id': 'as:url', '@type': '@id' },
  mediaType: 'as:mediaType',
  motivation: { '@id': 'oa:motivatedBy', '@type': '@vocab' },
  purpose: { '@id': 'oa:hasPurpose', '@type': '@vocab' },
  creator: { '@id': 'dcterms:creator', '@type': '@id' },
  created: { '@id': 'dcterms:created', '@type': 'xsd:dateTime' },
  format: 'dcterms:format',
  body: { '@id': 'oa:hasBody' },
  value: 'rdf:value',
  target: { '@id': 'oa:hasTarget' },
  source: { '@id': 'oa:hasSource', '@type': '@id' },
  selector: { '@id': 'oa:hasSelector' },
  refinedBy: { '@id': 'oa:refinedBy' },
  exact: 'oa:exact',
  prefix: 'oa:prefix',
  suffix: 'oa:suffix',
  language: 'dcterms:language',
  start: { '@id': 'oa:start', '@type': 'xsd:nonNegativeInteger' },
  end: { '@id': 'oa:end', '@type': 'xsd:nonNegativeInteger' },
  trackingId: 'dcterms:identifier',
};

function toMessage(p: Payload, webId: string | undefined, trackingId: string, image?: object) {
  const id = `urn:uuid:${crypto.randomUUID()}`, created = new Date().toISOString(), page = p.meta?.url;
  return {
    "@context": CONTEXT,
    id,
    type: "Create",
    actor: webId ?? "anonymous",
    published: created,
    object: {
      id: `${id}#annotation`,
      type: ["Note", "Annotation"],
      motivation: "commenting",
      name: `feedback (${p.type}) — ${page ?? "unknown page"}`,
      summary: [page && `on ${page}`, p.email ? `from ${p.email}` : webId ?? "anonymous"].filter(Boolean).join(" · "),
      content: p.message,
      url: page,
      attributedTo: webId,
      creator: webId,
      created,
      body: { type: "TextualBody", value: p.message, format: "text/plain", purpose: "commenting" },
      target: p.target ?? { type: "SpecificResource", source: page ?? "" },
      image,
      trackingId,
      "http://schema.org/email": p.email,
      "http://schema.org/about": p.meta,
    },
  };
}

/** Signed in when the visitor is; without when their pod's sign-in is not accepted here. */
async function post(type: string, body: BodyInit) {
  const init = { method: "POST", headers: { "Content-Type": type }, body };
  if (currentWebId()) {
    const res = await solidFetch(FEEDBACK_INBOX, init).catch(() => undefined);
    if (res && res.status !== 401 && res.status !== 403) return res;
  }
  return fetch(FEEDBACK_INBOX, init);
}

let registered: Promise<void> | undefined;
export const registerFeedback = () =>
  (registered ??= registerAdapter("ldn", {
    capabilities: { screenshot: true },
    async submit(payload: Payload) {
      try {
        let image: object | undefined;
        if (payload.screenshot) {
          const mediaType = payload.screenshot.type || "image/png", res = await post(mediaType, payload.screenshot), at = res.headers.get("location");
          if (!res.ok || !at) return { ok: false, error: "The screenshot could not be sent. Remove it or try again." };
          image = { type: "Image", url: new URL(at, FEEDBACK_INBOX).href, mediaType };
        }
        const trackingId = `FT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
        const res = await post("application/ld+json", JSON.stringify(toMessage(payload, currentWebId(), trackingId, image)));
        return res.ok ? { ok: true, trackingId } : { ok: false, error: `Your feedback could not be sent (${res.status}). Please try again later.` };
      } catch {
        return { ok: false, error: "Your feedback could not be sent. Check your connection and try again." };
      }
    },
  }));
