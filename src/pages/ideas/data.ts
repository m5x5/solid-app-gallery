import { useEffect, useState } from "react";
import { curie, localName } from "@/lib/vocab";
import { getApp, type App } from "@/lib/apps";

// What the steps of all journeys do to the pod (public/journey-actions.json, made by scripts/journey-actions.mjs).
export type Effect = { method: string; at: string; why: string; types: string[] };
export type Action = { step: string; part?: string; to?: string; label: string; picture?: string; does: Effect[] };
export type AppActions = { app: App; pictures: string; actions: Action[] };
export type Op = "read" | "write" | "delete";

export const opOf = (e: Effect): Op => (e.method === "GET" || e.method === "HEAD" ? "read" : e.method === "DELETE" ? "delete" : "write");
export const isRule = (e: Effect) => /\.ac[lr]$/.test(e.at);

let file: Promise<{ app: string; pictures: string; actions: Action[] }[]> | undefined;
export function useJourneyActions(): AppActions[] | undefined {
  const [all, setAll] = useState<AppActions[]>();
  useEffect(() => {
    file ??= fetch("/journey-actions.json").then((r) => r.json());
    file.then(
      (list) => setAll(list.flatMap((a) => (getApp(a.app) ? { ...a, app: getApp(a.app)! } : [])).sort((a, b) => a.app.name.localeCompare(b.app.name))),
      () => setAll([])
    );
  }, []);
  return all;
}

/** What a request is about, in a few words: the kind of data, else the place. */
export function thing(e: Effect): string {
  if (isRule(e)) return "Access rules";
  if (e.types.length) return words(localName(e.types[0]));
  if (/TypeIndex/i.test(e.at)) return "Type index";
  if (/^\{(webid|theirWebid)\}/i.test(e.at)) return "Profile";
  if (/inbox\//.test(e.at)) return "Inbox";
  return e.at.endsWith("/") ? "Folder" : "File";
}
export const words = (name: string) => name.replace(/([a-z])([A-Z])/g, "$1 $2");
export const typeName = (iri: string) => curie(iri);
