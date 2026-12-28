import { Parser, Store, type Term } from "n3";
import { curie, expandTerm, localName, NAMESPACES, registerPrefix } from "./vocab";
import { attributeNames, type ShapeLang } from "./shapes";
import type { JourneyGraph } from "@journey-viewer/ujg-jsonld";

// What an app asks the pod for at each step of its journey: a Turtle file next
// to the journey document (x.ujg.jsonld → x.requests.ttl). A step or transition
// has schema:potentialAction; each action names the method and address
// (schema:target) and the SHACL shape of the data (dcterms:conformsTo).
const SCHEMA = "http://schema.org/";
const DCT = "http://purl.org/dc/terms/";
const SH = "http://www.w3.org/ns/shacl#";
const OA = "http://www.w3.org/ns/oa#";

export type PodShapeProperty = {
  path: string; // CURIE
  type: string; // datatype, "IRI", or the name of a nested shape
  shape?: string; // id of the nested shape
  required: boolean;
  many: boolean;
  note?: string;
};
export type PodShape = { id: string; name: string; className?: string; published?: string; properties: PodShapeProperty[] };
export type PodRequest = { method: string; location: string; why: string; shape?: string; source?: string };
/** A term a step's screen shows, or lets the user change. */
export type ShownTerm = { term: string; isClass: boolean; edits: boolean };
export type PodRequests = {
  /** Step or transition ID → its requests, in order. */
  byNode: ReadonlyMap<string, readonly PodRequest[]>;
  shapes: ReadonlyMap<string, PodShape>;
  /** Step ID → the data on its screen, types first. */
  shown: ReadonlyMap<string, readonly ShownTerm[]>;
};
export type AppPodRequests = { graph: JourneyGraph; requests: PodRequests };

export function parsePodRequests(turtle: string, url: string): PodRequests {
  const store = new Store();
  // The file's own prefixes (the app's vocabulary, https schema.org) name its terms.
  store.addQuads(new Parser({ baseIRI: url }).parse(turtle, null, (pfx, ns) => registerPrefix(pfx, ns.value)));
  const one = (s: Term, p: string) => store.getObjects(s, p, null)[0];
  const num = (s: Term, p: string) => Number(one(s, p)?.value ?? 0);

  const byNode = new Map<string, PodRequest[]>();
  for (const node of store.getSubjects(SCHEMA + "potentialAction", null, null)) {
    const actions = store.getObjects(node, SCHEMA + "potentialAction", null);
    actions.sort((a, b) => num(a, SCHEMA + "position") - num(b, SCHEMA + "position"));
    byNode.set(
      node.value,
      actions.flatMap((a) => {
        const target = one(a, SCHEMA + "target");
        if (!target) return [];
        return {
          method: one(target, SCHEMA + "httpMethod")?.value ?? "",
          location: one(target, SCHEMA + "urlTemplate")?.value ?? "",
          why: one(a, SCHEMA + "description")?.value ?? "",
          shape: one(a, DCT + "conformsTo")?.value,
          source: one(a, DCT + "source")?.value,
        };
      })
    );
  }

  const nameOf = (s: Term) => one(s, SH + "name")?.value ?? s.value;
  const shapes = new Map<string, PodShape>();
  for (const s of store.getSubjects(SH + "property", null, null)) {
    const cls = one(s, SH + "targetClass");
    const props = store.getObjects(s, SH + "property", null).sort((a, b) => num(a, SH + "order") - num(b, SH + "order"));
    shapes.set(s.value, {
      id: s.value,
      name: nameOf(s),
      className: cls && curie(cls.value),
      published: one(s, DCT + "isVersionOf")?.value,
      properties: props.map((p) => {
        const nested = one(p, SH + "node");
        return {
          path: curie(one(p, SH + "path")?.value ?? ""),
          type: nested ? nameOf(nested) : (one(p, SH + "datatype")?.value.split("#").pop() ?? "IRI"),
          shape: nested?.value,
          required: num(p, SH + "minCount") > 0,
          many: !one(p, SH + "maxCount"),
          note: one(p, SH + "description")?.value,
        };
      }),
    });
  }
  // What a step shows: web annotations on the step, like the marks on screenshots.
  const shown = new Map<string, ShownTerm[]>();
  for (const { subject, object: step } of store.getQuads(null, OA + "hasTarget", null, null)) {
    const edits = one(subject, OA + "motivatedBy")?.value === OA + "editing";
    const terms = store.getObjects(subject, OA + "hasBody", null).map((b) => ({
      term: curie(b.value),
      isClass: /^[A-Z]/.test(localName(b.value)),
      edits,
    }));
    shown.set(step.value, [...(shown.get(step.value) ?? []), ...terms]);
  }
  for (const terms of shown.values()) terms.sort((a, b) => Number(b.isClass) - Number(a.isClass));
  return { byNode, shapes, shown };
}

export type PodUse = { step: string; label: string; request: PodRequest };
export type PodLocation = { location: string; shapes: string[]; read: PodUse[]; write: PodUse[]; delete: PodUse[] };

/** The same requests by place in the pod instead of by step. */
export function podLocations({ graph, requests }: AppPodRequests): { label: string; locations: PodLocation[] }[] {
  const byLocation = new Map<string, PodLocation>();
  const add = (step: string, label: string, list?: readonly PodRequest[]) => {
    for (const request of list ?? []) {
      let l = byLocation.get(request.location);
      if (!l) byLocation.set(request.location, (l = { location: request.location, shapes: [], read: [], write: [], delete: [] }));
      if (request.shape && !l.shapes.includes(request.shape)) l.shapes.push(request.shape);
      const verb = request.method === "GET" || request.method === "HEAD" ? "read" : request.method === "DELETE" ? "delete" : "write";
      l[verb].push({ step, label, request });
    }
  };
  for (const s of graph.states) add(s.id, s.label, requests.byNode.get(s.id));
  // An action is found on the step it leaves.
  for (const t of graph.transitions) add(t.from, t.label, requests.byNode.get(t.id));

  const groupOf = (l: string) =>
    l.endsWith(".acl") ? "Permissions" : l.startsWith("{pod}") ? "Your pod" : l.startsWith("{ownerPod}") ? "The pod of somebody who shares with you"
      : l.startsWith("{personPod}") ? "Other people's pods" : l.startsWith("{issuer}") ? "Sign-in provider" : "WebID profiles";
  const uses = (l: PodLocation) => l.read.length + l.write.length + l.delete.length;
  return ["Your pod", "The pod of somebody who shares with you", "Other people's pods", "Permissions", "WebID profiles", "Sign-in provider"]
    .map((label) => ({
      label,
      locations: [...byLocation.values()].filter((l) => groupOf(l.location) === label).sort((a, b) => uses(b) - uses(a)),
    }))
    .filter((g) => g.locations.length > 0);
}

const LINKML: Record<string, string> = { dateTime: "datetime" };
const SHAPES_NS = "https://solidproject.solidcommunity.net/catalog/shapes#";

/** A shape with the shapes it refers to, written out in the chosen notation. */
export function podShapeText(root: PodShape, shapes: PodRequests["shapes"], lang: ShapeLang): string {
  const all: PodShape[] = [];
  const visit = (s?: PodShape) => {
    if (!s || all.includes(s)) return;
    all.push(s);
    for (const p of s.properties) if (p.shape) visit(shapes.get(p.shape));
  };
  visit(root);

  const terms = all.flatMap((s) => [s.className ?? "", ...s.properties.map((p) => p.path)]);
  const prefixes = [...new Set(terms.map((t) => t.split(":")[0]).filter(Boolean))].map((pfx) => {
    // Two namespaces can share a prefix (http and https schema.org): the one this file used wins.
    const used = [...NAMESPACES].reverse().find(([p]) => p === pfx);
    return [pfx, used?.[1] ?? expandTerm(`${pfx}:`)] as const;
  });
  const out: string[] = [];

  if (lang === "linkml") {
    out.push("prefixes:", "  linkml: https://w3id.org/linkml/", ...prefixes.map(([p, ns]) => `  ${p}: ${ns}`));
    out.push("imports:", "  - linkml:types", "classes:");
    for (const s of all) {
      out.push(`  ${s.name}:`);
      if (s.className) out.push(`    class_uri: ${s.className}`);
      out.push("    attributes:");
      const names = attributeNames(s.properties.map((p) => p.path));
      for (const [i, p] of s.properties.entries()) {
        out.push(`      ${names[i]}:`, `        slot_uri: ${p.path}`);
        out.push(`        range: ${p.type === "IRI" ? "uriorcurie" : (LINKML[p.type] ?? p.type)}`);
        if (p.required) out.push("        required: true");
        if (p.many) out.push("        multivalued: true");
        if (p.note) out.push(`        comments: [${JSON.stringify(p.note)}]`);
      }
    }
  } else if (lang === "shacl") {
    out.push("@prefix sh: <http://www.w3.org/ns/shacl#> .", "@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .");
    out.push(...prefixes.map(([p, ns]) => `@prefix ${p}: <${ns}> .`), `@prefix : <${SHAPES_NS}> .`);
    for (const s of all) {
      out.push("", `:${s.name}Shape a sh:NodeShape ;`);
      if (s.className) out.push(`  sh:targetClass ${s.className} ;`);
      out.push("  sh:property");
      s.properties.forEach((p, i) => {
        const parts = [`sh:path ${p.path}`];
        parts.push(p.shape ? `sh:node :${p.type}Shape` : p.type === "IRI" ? "sh:nodeKind sh:IRI" : `sh:datatype xsd:${p.type}`);
        if (p.required) parts.push("sh:minCount 1");
        if (!p.many) parts.push("sh:maxCount 1");
        if (p.note) parts.push(`sh:description ${JSON.stringify(p.note)}`);
        out.push(`    [ ${parts.join(" ; ")} ]${i === s.properties.length - 1 ? " ." : " ,"}`);
      });
    }
  } else {
    out.push("PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>", ...prefixes.map(([p, ns]) => `PREFIX ${p}: <${ns}>`), `PREFIX : <${SHAPES_NS}>`);
    for (const s of all) {
      out.push("", `:${s.name}Shape {`);
      if (s.className) out.push(`  a [ ${s.className} ] ;`);
      s.properties.forEach((p, i) => {
        const value = p.shape ? `@:${p.type}Shape` : p.type === "IRI" ? "IRI" : `xsd:${p.type}`;
        const card = p.many ? (p.required ? " +" : " *") : p.required ? "" : " ?";
        out.push(`  ${p.path} ${value}${card}${i === s.properties.length - 1 ? "" : " ;"}${p.note ? `  # ${p.note}` : ""}`);
      });
      out.push("}");
    }
  }
  return out.join("\n") + "\n";
}
