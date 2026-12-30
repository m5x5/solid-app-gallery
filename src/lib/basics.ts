import { useEffect, useState } from "react";

// What Solid apps can really do (public/basics.json, made by scripts/basics.mjs).

export type Answer = "yes" | "partly" | "no" | "unknown" | "na";
export type How = "live" | "code" | "docs";
export type Link = [label: string, url: string];
export type Given = [answer: Answer, text?: string, how?: How | null, links?: Link[]];
export interface Question {
  id: string;
  short: string;
  ask: string;
  means: string;
  first: boolean;
  promise: { kind: string; who: string; text: string; url: string } | null;
}
export interface TestedApp {
  slug: string;
  name: string;
  /** Missing when the address no longer exists. */
  url?: string;
  code?: string;
  answers: Record<string, Given>;
}
export interface WholeSolid {
  id: string;
  ask: string;
  promise: string | null;
  who: Link | null;
  found: string;
  sources: Link[];
}
export type SignUp = "open" | "closed" | "soon" | "unknown" | "moving" | "unreachable";
export interface Provider {
  name: string;
  url?: string;
  signUp: SignUp;
  official: boolean;
  where?: string;
  rules?: string;
  note?: string;
}
/** Two apps tried with the same data: does `to` show what `from` saved? */
export interface Pair {
  kind: string;
  from: string;
  to: string;
  a: Exclude<Answer, "na">;
  text: string;
  links?: Link[];
}
export interface BasicsFile {
  tested: string;
  checked: string;
  library: string[];
  questions: Question[];
  apps: TestedApp[];
  solid: WholeSolid[];
  providers: Provider[];
  pairs?: { checked: string; how: string; items: Pair[] };
}

export const COUNTED = ["yes", "partly", "no", "unknown"] as const;
export const ANSWER: Record<Answer, string> = { yes: "Yes", partly: "Partly", no: "No", unknown: "Can’t say yet", na: "Doesn’t apply" };
export const HOW: Record<How, string> = { live: "Tried live", code: "Read in the code", docs: "Documentation" };

export const withAnswer = (data: BasicsFile, question: string, answer: Answer) => data.apps.filter((a) => a.answers[question][0] === answer);

let file: Promise<BasicsFile> | undefined;
const load = () =>
  (file ??= fetch("/basics.json")
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<BasicsFile>;
    })
    .catch((e) => {
      file = undefined; // try again next time
      throw e;
    }));

/** The whole file; `failed` when it could not be loaded. */
export function useBasics(): { data?: BasicsFile; failed: boolean } {
  const [data, setData] = useState<BasicsFile>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    load().then(
      (d) => alive && setData(d),
      () => alive && setFailed(true)
    );
    return () => {
      alive = false;
    };
  }, []);
  return { data, failed };
}
