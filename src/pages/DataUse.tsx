import { useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useHead } from "@/lib/seo";
import { Compare } from "./ideas/Compare";
import { DataLanes } from "./ideas/DataLanes";
import { SharedPod } from "./ideas/SharedPod";
import { useJourneyActions } from "./ideas/data";
import { Legend } from "./ideas/parts";

const VIEWS = ["pod", "compare", "lanes"];

/** What all apps with a user journey do with the data in a pod, seen in three ways. */
export function DataUse() {
  useHead({ title: "Data use", description: "What Solid apps read and write in your pod, and which apps work with the same kinds of data.", path: "/data-use" });
  const all = useJourneyActions();
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find((v) => v === params.get("view")) ?? VIEWS[0];
  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-2xl font-bold">Data use</h1>
        <span className="rounded-full border border-border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Experimental</span>
      </div>
      <div className="mb-5 mt-2 flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-prose text-muted-foreground">What apps read and write in your pod, and which of them work with the same data. We are still trying out these views, so they may change or contain mistakes.</p>
        <Legend />
      </div>
      <Tabs value={view} onValueChange={(v) => setParams(v === VIEWS[0] ? {} : { view: v }, { replace: true, preventScrollReset: true })}>
        <TabsList aria-label="View">
          <TabsTrigger value="pod">Same data</TabsTrigger>
          <TabsTrigger value="compare">Compare steps</TabsTrigger>
          <TabsTrigger value="lanes">Step by step</TabsTrigger>
        </TabsList>
        {!all ? (
          <Loader2 className="mx-auto mt-16 h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />
        ) : !all.length ? (
          <p className="pt-5 text-sm text-muted-foreground">The data could not be loaded. Reload the page to try again.</p>
        ) : (
          <>
            <TabsContent value="pod" className="pt-5"><SharedPod all={all} /></TabsContent>
            <TabsContent value="compare" className="pt-5"><Compare all={all} /></TabsContent>
            <TabsContent value="lanes" className="pt-5"><DataLanes all={all} /></TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}
