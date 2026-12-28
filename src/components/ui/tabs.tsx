import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

const Tabs = TabsPrimitive.Root;

const TabsList = ({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) => (
  <div className="border-b border-border">
    {/* Reaches a little past the line on both sides, so that the first tab's focus ring isn't cut off. */}
    <TabsPrimitive.List className={cn("no-scrollbar -mx-2.5 -mb-px flex gap-6 overflow-x-auto px-2.5", className)} {...props} />
  </div>
);

// Like the site's main navigation: same text size, and the focus ring goes around the word, where the scrolling row can't cut it off.
const TabsTrigger = ({ className, children, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) => (
  <TabsPrimitive.Trigger
    className={cn(
      "group shrink-0 border-b-2 border-transparent py-3 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground data-[state=active]:border-foreground data-[state=active]:text-foreground",
      className
    )}
    {...props}
  >
    <span className="-mx-2 block rounded-md px-2 group-focus-visible:ring-2 group-focus-visible:ring-ring">{children}</span>
  </TabsPrimitive.Trigger>
);

const TabsContent = ({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) => (
  <TabsPrimitive.Content className={cn("mt-6 outline-none", className)} {...props} />
);

export { Tabs, TabsList, TabsTrigger, TabsContent };
