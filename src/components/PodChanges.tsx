import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { AuthDialog } from "@/components/AuthDialog";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatTime } from "@/lib/dates";
import {
  compare,
  editsBySubject,
  localName,
  takeSnapshot,
  topFolders,
  type Changes,
  type Detail,
  type Fact,
  type FileChange,
  type Progress,
} from "@/lib/pod-changes";
import { dropResult, dropWatch, loadResults, loadWatch, saveResult, saveWatch, type Result, type Watch } from "@/lib/pod-changes-store";
import { storageRoot } from "@/lib/sai-storage";
import { solidFetch } from "@/lib/solid-auth";
import { useSolid } from "@/lib/solid-context";
import { podRootFromWebId } from "@/lib/solid-data";
import { cn } from "@/lib/utils";

// "What did this app change in my pod?": remember the pod, use the app, compare.

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

export function PodChanges({ appId, appName, appUrl }: { appId: string; appName: string; appUrl?: string }) {
  const { isLoggedIn, webId, loading } = useSolid();
  const [authOpen, setAuthOpen] = useState(false);
  return (
    <section className="max-w-4xl">
      <h2 className="text-lg font-semibold">What {appName} changes in your pod</h2>
      {loading ? null : isLoggedIn && webId ? (
        // A new person or app starts from nothing.
        <Watching key={`${webId} ${appId}`} appId={appId} appName={appName} appUrl={appUrl} webId={webId} />
      ) : (
        <>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            The gallery remembers your pod, you use {appName}, and then you see every file it created, changed or deleted.
          </p>
          <Button className="mt-5" onClick={() => setAuthOpen(true)}>
            Log in to your pod
          </Button>
          <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
        </>
      )}
    </section>
  );
}

function Watching({ appId, appName, appUrl, webId }: { appId: string; appName: string; appUrl?: string; webId: string }) {
  const [root, setRoot] = useState<string>();
  const [folders, setFolders] = useState<string[]>([]);
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [watch, setWatch] = useState<Watch>();
  const [results, setResults] = useState<Result[]>([]);
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState<Progress>();
  const [error, setError] = useState("");
  const running = useRef<AbortController>(undefined);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [w, r] = await Promise.all([loadWatch(webId, appId), loadResults(webId, appId)]);
      if (!alive) return;
      setWatch(w);
      setResults(r);
      const pod = (await storageRoot(webId)) ?? podRootFromWebId(webId);
      // What the gallery itself keeps in the pod is not the app's doing.
      const top = (await topFolders(solidFetch, pod)).filter((f) => f !== `${pod}solid-gallery/`);
      if (!alive) return;
      setRoot(pod);
      setFolders(top);
    })()
      .catch((e: Error) => alive && setError(`Your pod could not be read (${e.message}).`))
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
      running.current?.abort();
    };
  }, [webId, appId]);

  const work = useCallback(async (job: (signal: AbortSignal) => Promise<void>) => {
    const stop = new AbortController();
    running.current = stop;
    setError("");
    setProgress({ folders: 0, files: 0 });
    try {
      await job(stop.signal);
    } catch (e) {
      if (!stop.signal.aborted) setError(`That did not work (${(e as Error).message}). Nothing was changed.`);
    } finally {
      if (running.current === stop) setProgress(undefined);
    }
  }, []);

  const remember = () =>
    work(async (signal) => {
      const chosen = folders.filter((f) => !left.has(f));
      const before = await takeSnapshot(solidFetch, root!, chosen, { onProgress: setProgress, signal });
      before.skipped = [...left];
      const w = { appId, webId, before };
      await saveWatch(w);
      setWatch(w);
    });

  const check = () =>
    work(async (signal) => {
      const { before } = watch!;
      // Folders that came since are the app's most likely trace.
      const now = (await topFolders(solidFetch, before.root)).filter((f) => f !== `${before.root}solid-gallery/`);
      const chosen = [...before.folders, ...now.filter((f) => !(before.skipped ?? []).includes(f) && !before.folders.includes(f))];
      const after = await takeSnapshot(solidFetch, before.root, chosen, { before, onProgress: setProgress, signal });
      const r: Result = { id: `${appId} ${before.takenAt}`, appId, webId, from: before.takenAt, to: after.takenAt, changes: compare(before, after) };
      await saveResult(r);
      setResults(await loadResults(webId, appId));
    });

  const finish = async () => {
    await dropWatch(webId, appId);
    setWatch(undefined);
  };
  const forget = async (id: string) => {
    await dropResult(id);
    setResults(await loadResults(webId, appId));
  };

  const count = watch ? Object.keys(watch.before.files).length : 0;
  const chosen = folders.length - left.size;
  return (
    <>
      <p className="mt-1 max-w-prose text-sm text-muted-foreground">
        {watch
          ? `Remembered ${plural(count, "file")} on ${formatDateTime(watch.before.takenAt)}. Use ${appName} with this pod now, then come back and compare.`
          : `The gallery remembers your pod, you use ${appName}, and then you see every file it created, changed or deleted.`}
      </p>

      {progress ? (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button loading>{watch ? "Comparing" : "Remembering"}</Button>
          <Button variant="ghost" onClick={() => running.current?.abort()}>
            Cancel
          </Button>
          <span role="status" className="text-sm tabular-nums text-muted-foreground">
            {plural(progress.folders, "folder")}, {plural(progress.files, "file")}
          </span>
        </div>
      ) : watch ? (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button onClick={check}>Show what changed</Button>
          {appUrl && (
            <Button asChild variant="outline">
              <a href={appUrl} target="_blank" rel="noreferrer">
                Open {appName} <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            </Button>
          )}
          <Button variant="ghost" onClick={finish}>
            Stop watching
          </Button>
        </div>
      ) : (
        <>
          <Button className="mt-5" onClick={remember} disabled={!ready || !root}>
            Remember my pod
          </Button>
          {folders.length > 0 && (
            <details className="mt-4 text-sm">
              <summary className="w-fit cursor-pointer rounded text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                {left.size ? `Looks at ${chosen} of ${plural(folders.length, "folder")}` : "Looks at the whole pod"}
              </summary>
              <div className="mt-3 flex gap-4">
                <button type="button" className="font-medium underline-offset-2 hover:underline" onClick={() => setLeft(new Set())}>All</button>
                <button type="button" className="font-medium underline-offset-2 hover:underline" onClick={() => setLeft(new Set(folders))}>None</button>
              </div>
              <ul className="mt-2 columns-2 gap-8 sm:columns-3">
                {folders.map((f) => (
                  <li key={f}>
                    <label className="flex min-w-0 cursor-pointer items-center gap-2 py-1">
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-foreground"
                        checked={!left.has(f)}
                        onChange={() =>
                          setLeft((s) => {
                            const next = new Set(s);
                            if (!next.delete(f)) next.add(f);
                            return next;
                          })
                        }
                      />
                      <span className="truncate">{localName(f)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}

      {results.map((r, i) => (
        <ResultView key={r.id} result={r} root={watch?.before.root ?? root ?? ""} appName={appName} open={i === 0} onForget={() => forget(r.id)} />
      ))}

      <p className="mt-10 max-w-prose text-xs leading-relaxed text-muted-foreground">
        Pods don't record which app made a change, so this lists everything that changed in the meantime, by any app. The gallery only reads your pod. What it remembers stays in this browser and is deleted when you log out.
      </p>
    </>
  );
}

// ---------------------------------------------------------------- a result

const GROUPS = [
  { what: "created", label: "Created" },
  { what: "changed", label: "Changed" },
  { what: "deleted", label: "Deleted" },
] as const;

function headline(c: Changes): string {
  const parts = GROUPS.flatMap((g) => {
    const n = c.files.filter((f) => f.what === g.what).length;
    return n ? [`${plural(n, "file")} ${g.what}`] : [];
  });
  if (c.sharing.length) parts.push(`access changed in ${plural(c.sharing.length, "place")}`);
  return parts.length ? parts.join(", ").replace(/^./, (x) => x.toUpperCase()) : "Nothing changed";
}

function ResultView({ result, root, appName, open, onForget }: { result: Result; root: string; appName: string; open: boolean; onForget: () => void }) {
  const { changes: c, from, to } = result;
  const sameDay = formatDateTime(from).slice(0, 10) === formatDateTime(to).slice(0, 10);
  const short = (url: string) => decode(url.startsWith(root) ? url.slice(root.length) || "The whole pod" : url);
  return (
    <details open={open} className="group/result mt-10 border-t border-border pt-5" data-testid="pod-changes-result">
      <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <h3 className="text-base font-semibold">{headline(c)}</h3>
        <span className="text-sm tabular-nums text-muted-foreground">
          {formatDateTime(from)} to {sameDay ? formatTime(to) : formatDateTime(to)}
        </span>
      </summary>

      {!c.files.length && !c.sharing.length && (
        <p className="mt-2 text-sm text-muted-foreground">{appName} left no trace in the {plural(c.looked, "file")} looked at.</p>
      )}

      {c.sharing.length > 0 && (
        <div className="mt-6">
          <h4 className="border-b border-border pb-2 text-xs font-medium text-muted-foreground">Who has access</h4>
          {c.sharing.map((s) => (
            <div key={s.url} className="border-b border-border py-2.5">
              <span className="break-all font-mono text-[13px]">{short(s.url)}</span>
              <Values added={s.added} removed={s.removed} />
            </div>
          ))}
        </div>
      )}

      {GROUPS.map((g) => {
        const files = c.files.filter((f) => f.what === g.what);
        return files.length ? (
          <div key={g.what} className="mt-6">
            <h4 className="border-b border-border pb-2 text-xs font-medium text-muted-foreground">{g.label}</h4>
            <Limited items={files} limit={50} render={(f) => <FileRow key={f.url} file={f} short={short} open={files.length === 1} />} />
          </div>
        ) : null;
      })}

      {c.unread.length > 0 && (
        <p className="mt-5 max-w-prose text-sm text-muted-foreground">
          Not looked at, because the gallery may not read them: {c.unread.slice(0, 5).map(short).join(", ")}
          {c.unread.length > 5 && ` and ${c.unread.length - 5} more`}.
        </p>
      )}
      <Button variant="ghost" size="sm" className="-ml-3 mt-4 text-muted-foreground" onClick={onForget}>
        <Trash2 className="size-4" aria-hidden="true" /> Delete this result
      </Button>
    </details>
  );
}

function FileRow({ file, short, open }: { file: FileChange; short: (url: string) => string; open: boolean }) {
  const d = file.detail;
  const path = <span className="min-w-0 flex-1 break-all font-mono text-[13px]">{short(file.url)}</span>;
  if (d.kind === "same" || d.kind === "none")
    return (
      <div className="flex flex-wrap items-baseline gap-x-4 border-b border-border py-2.5">
        {path}
        {file.what === "changed" && (
          <span className="text-xs text-muted-foreground">{d.kind === "same" ? "Saved again, same content" : "Content can't be compared"}</span>
        )}
      </div>
    );
  return (
    <details open={open} className="border-b border-border">
      <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-x-4 rounded py-2.5 outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        {path}
        <span className="text-xs tabular-nums text-muted-foreground">{amount(d, file.what)}</span>
      </summary>
      <div className="pb-5 pt-1 sm:pl-4">
        {d.kind === "facts" ? (
          <Limited
            items={editsBySubject(d)}
            limit={20}
            render={({ subject, edits }) => (
              <div key={subject} className="mb-4 last:mb-0">
                <div className="mb-1 break-all text-sm font-medium" title={subject}>{subjectName(subject, file.url)}</div>
                <dl>
                  {edits.map((e) => (
                    <div key={e.p} className="grid gap-x-4 py-1 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
                      <dt className="break-words text-muted-foreground" title={e.p}>{localName(e.p)}</dt>
                      <dd className="min-w-0">
                        <Values added={e.added.map(show)} removed={e.removed.map(show)} quiet={file.what !== "changed"} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          />
        ) : (
          <div className="font-mono text-[13px]">
            <Values added={d.added} removed={d.removed} quiet={file.what !== "changed"} />
          </div>
        )}
      </div>
    </details>
  );
}

function amount(d: Extract<Detail, { added: unknown[] }>, what: FileChange["what"]): string {
  const unit = d.kind === "facts" ? "value" : "line";
  if (what !== "changed") return plural((what === "created" ? d.added : d.removed).length, unit);
  return [d.added.length && `${plural(d.added.length, unit)} added`, d.removed.length && `${d.removed.length.toLocaleString("en")} removed`].filter(Boolean).join(", ");
}

const show = (f: Fact) => (f.literal ? f.o || "(empty)" : decode(f.o));

function subjectName(subject: string, url: string): string {
  if (subject === url) return "This file";
  if (subject.startsWith(`${url}#`)) return decode(subject.slice(url.length));
  return decode(subject);
}

function decode(s: string): string {
  try {
    return decodeURI(s);
  } catch {
    return s;
  }
}

/** Removed values above added ones; `quiet` when the whole file is new or gone and the sign says nothing more. */
function Values({ added, removed, quiet }: { added: string[]; removed: string[]; quiet?: boolean }) {
  const all = [...removed.map((text) => ({ text, sign: "−" })), ...added.map((text) => ({ text, sign: "+" }))];
  return (
    <Limited
      items={all}
      limit={30}
      render={({ text, sign }, i) => (
        <div key={i} className={cn("flex gap-2 text-sm [font-family:inherit]", !quiet && sign === "−" && "text-muted-foreground")}>
          {!quiet && (
            <span className={cn("w-3 shrink-0 select-none text-center", sign === "+" && "font-semibold")}>
              <span aria-hidden="true">{sign}</span>
              <span className="sr-only">{sign === "+" ? "Added:" : "Removed:"}</span>
            </span>
          )}
          <span className={cn("min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]", !quiet && sign === "−" && "line-through decoration-muted-foreground/50")}>
            {text.length > 600 ? `${text.slice(0, 600)}…` : text || " "}
          </span>
        </div>
      )}
    />
  );
}

function Limited<T>({ items, limit, render }: { items: T[]; limit: number; render: (item: T, i: number) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <>
      {(all ? items : items.slice(0, limit)).map(render)}
      {!all && items.length > limit && (
        <button type="button" className="mt-2 text-sm font-medium underline-offset-2 hover:underline" onClick={() => setAll(true)}>
          Show {(items.length - limit).toLocaleString("en")} more
        </button>
      )}
    </>
  );
}
