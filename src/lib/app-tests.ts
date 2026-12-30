import { useEffect, useState } from "react";

// The results of using every app with a test program (public/app-tests.json), made by ~/Software/private/solid-app-checks:
// node scripts/all.mjs runs the tests, node scripts/gallery.mjs writes the file.
export const CHECKS = [
  { id: "open", short: "Opens", ask: "Does it open?" },
  { id: "signin", short: "Sign-in", ask: "Can I sign in with my own pod provider?" },
  { id: "main", short: "Main job", ask: "Does its main job work?" },
  { id: "pod", short: "Second device", ask: "Is it there on a second device too?" },
] as const;
export type Check = (typeof CHECKS)[number]["id"];
export type Outcome = "passed" | "failed" | "not reached" | "none";
export type State = "passed" | "failed" | "cannot" | "waiting";
export type AppTest = {
  slug: string;
  name: string;
  url?: string;
  state: State;
  running?: boolean;
  at?: string;
  does?: string;
  insight?: string;
  reason?: string;
  checks?: Record<Check, Outcome>;
  seconds?: number;
  steps?: { check: Check; label: string; ok: boolean }[];
  failed?: { label: string; expected: string };
};
export type Finding = { title: string; text: string; apps?: string[] };
export type PairTest = { from: string; to: string; does: string; state: State; at: string; text: string };
export type AppTests = { apps: AppTest[]; findings: Finding[]; pairs: PairTest[] };

/** null when it could not be loaded. While tests are running, asks again every few seconds. */
export function useAppTests(): AppTests | null | undefined {
  const [data, setData] = useState<AppTests | null>();
  const running = data?.apps.some((a) => a.running);
  useEffect(() => {
    let alive = true;
    const load = () => fetch("/app-tests.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => alive && setData(d), () => alive && setData((d) => d ?? null));
    if (running === undefined) load();
    const timer = running ? setInterval(load, 4000) : undefined;
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [running]);
  return data;
}
