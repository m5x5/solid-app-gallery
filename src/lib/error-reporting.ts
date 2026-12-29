import * as Sentry from "@sentry/react";
import { ERROR_INBOX } from "@/config";

// Error tracking without a tracking server: Sentry's browser library catches the
// errors, and each one is POSTed as a small Turtle document to an inbox in the
// admin pod. The inbox lets everyone append and only the owner read
// (scripts/error-inbox.mjs creates it and lists what arrived).
//
// The whole event is one JSON literal, cheap to write; a few triples next to it
// (what, when, which build, which group) are there to be queried.

const MAX_REPORTS = 10; // per page load, so an error loop can't flood the pod
const MAX_JSON = 40_000; // fetch with keepalive allows 64 KB in total

type Json = Record<string, unknown>;

// Query strings and fragments can hold login codes and personal data.
const stripQueries = (text: string) =>
  text.replace(/(\bhttps?:\/\/[^\s?#"'<>)]+)[?#][^\s"'<>)]*/g, "$1");

function browserName(): string {
  const ua = navigator.userAgent;
  const m =
    /(Edg|OPR|Firefox)\/(\d+)/.exec(ua) || /(Chrome)\/(\d+)/.exec(ua) || /(?:Version)\/(\d+).*(Safari)/.exec(ua);
  if (!m) return "unknown";
  return /^\d/.test(m[1]) ? `${m[2]} ${m[1]}` : `${m[1]} ${m[2]}`;
}

// Same error, same group, also across builds: file hashes, ids and numbers differ.
export function groupKey(headline: string): string {
  const text = headline
    .replace(/-[\w-]{8}(\.(?:js|css))/g, "$1")
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, "#")
    .replace(/\d+/g, "#");
  let h = 0xcbf29ce484222325n; // FNV-1a, 64 bit
  for (const byte of new TextEncoder().encode(text)) h = BigInt.asUintN(64, (h ^ BigInt(byte)) * 0x100000001b3n);
  return h.toString(16).padStart(16, "0");
}

// JSON's string escapes are all valid in Turtle.
const literal = (text: string) => JSON.stringify(text);

export function toTurtle(event: Sentry.Event, inbox: string): { group: string; turtle: string } {
  const thrown = event.exception?.values?.at(-1);
  const headline = stripQueries(
    thrown ? `${thrown.type ?? "Error"}: ${thrown.value ?? ""}` : event.message || "Unknown error"
  ).slice(0, 500);
  const group = groupKey(headline);

  // Only named fields: no user, cookies, headers, clicks or requested addresses.
  const payload: Json = {
    event_id: event.event_id,
    message: event.message && stripQueries(event.message),
    tags: event.tags,
    exception: event.exception?.values?.map((e) => ({
      type: e.type,
      value: e.value && stripQueries(e.value).slice(0, 2000),
      handled: e.mechanism?.handled,
      frames: e.stacktrace?.frames?.slice(-30).map((f) => ({
        file: f.filename && stripQueries(f.filename),
        function: f.function,
        line: f.lineno,
        column: f.colno,
      })),
    })),
  };
  let json = JSON.stringify(payload);
  if (json.length > MAX_JSON) json = JSON.stringify({ event_id: event.event_id, truncated: true });

  const at = new Date((event.timestamp ?? Date.now() / 1000) * 1000).toISOString();
  const page = (location.origin + location.pathname).replace(/[<>"{}|\\^`\s]/g, encodeURIComponent);
  const turtle = `@prefix schema: <https://schema.org/>.
@prefix dcterms: <http://purl.org/dc/terms/>.
@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>.
@prefix xsd: <http://www.w3.org/2001/XMLSchema#>.

<> a schema:Report;
  schema:about <${inbox}#${group}>;
  schema:headline ${literal(headline)};
  schema:dateCreated "${at}"^^xsd:dateTime;
  schema:softwareVersion ${literal(event.release ?? "unknown")};
  schema:instrument ${literal(browserName())};
  schema:genre ${literal(event.level ?? "error")};
  schema:keywords ${literal(event.environment ?? "unknown")};
  dcterms:source <${page}>;
  rdf:value ${literal(json)}^^rdf:JSON.
`;
  return { group, turtle };
}

// Reports wait in the tab's storage until the pod has taken them. Opening an app
// page keeps the pod busy for several seconds, and a report sent then fails with
// "Lock expired"; the queue tries again, also after a reload.
const QUEUE_KEY = "gallery:error-reports";
const RETRY_MS = [8_000, 20_000, 60_000];

function readQueue(): string[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(QUEUE_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((r) => typeof r === "string") : [];
  } catch {
    return [];
  }
}

let queue: string[] = [];
let attempt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function saveQueue() {
  try {
    sessionStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    /* no storage: the reports still go out unless the page is left first */
  }
}

function schedule(ms: number) {
  timer ??= setTimeout(() => void deliver(), ms);
}

async function deliver() {
  while (queue.length) {
    let status = 0;
    try {
      // The plain fetch, without the login: nobody's WebID ends up in a report.
      const res = await fetch(ERROR_INBOX, {
        method: "POST",
        headers: { "Content-Type": "text/turtle" },
        body: queue[0],
        credentials: "omit",
        keepalive: true,
      });
      status = res.status;
    } catch {
      /* offline or blocked: try again */
    }
    const busy = status === 0 || status === 429 || status >= 500;
    if (busy && attempt < RETRY_MS.length) {
      timer = undefined;
      schedule(RETRY_MS[attempt++]);
      return;
    }
    if (status < 200 || status >= 300) console.warn(`[gallery] error report not accepted (${status || "no answer"})`);
    queue.shift();
    saveQueue();
    attempt = 0;
  }
  timer = undefined;
}

function podTransport() {
  const seen = new Set<string>();
  return {
    // Done as soon as the report is stored, so a reload may follow at once.
    async send(envelope: unknown) {
      const [, items] = envelope as [unknown, [{ type: string }, unknown][]];
      for (const [header, body] of items) {
        if (header.type !== "event") continue;
        const { group, turtle } = toTurtle(body as Sentry.Event, ERROR_INBOX);
        if (seen.has(group) || seen.size >= MAX_REPORTS) continue;
        seen.add(group);
        queue.push(turtle);
        saveQueue();
        schedule(500);
      }
      return {};
    },
    async flush() {
      return true;
    },
  };
}

export function initErrorReporting() {
  // Not on the dev server, where half-done edits would fill the inbox.
  if (!import.meta.env.PROD || !ERROR_INBOX) return;
  // Left over from before a reload; by then the page has finished loading.
  queue = readQueue().slice(0, MAX_REPORTS);
  if (queue.length) schedule(RETRY_MS[0]);
  Sentry.init({
    // Sentry only starts with a DSN; the transport below never uses it.
    dsn: "https://pod@errors.invalid/1",
    transport: podTransport,
    release: __RELEASE__,
    environment: /^(localhost|127\.|\[::1\])/.test(location.hostname) ? "local" : "production",
    ignoreErrors: ["ResizeObserver loop", /^Script error\.?$/],
  });
}
