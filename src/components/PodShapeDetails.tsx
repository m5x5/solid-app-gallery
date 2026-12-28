import { useMemo } from "react";
import { ShapeFrame } from "@/components/ShapeFrame";
import { podShapeText, type PodRequests, type PodShape } from "@/lib/pod-requests";
import { useShapeLang } from "@/lib/shape-lang-context";

// A request's shape, folded until asked for, in the notation chosen on the tab.
export function PodShapeDetails({ shape, shapes }: { shape: PodShape; shapes: PodRequests["shapes"] }) {
  const { lang } = useShapeLang();
  const text = useMemo(() => podShapeText(shape, shapes, lang), [shape, shapes, lang]);
  return (
    <details className="min-w-0 max-w-full">
      <summary className="w-fit cursor-pointer text-xs text-muted-foreground hover:text-foreground">
        Shape: <span className="font-medium text-foreground">{shape.name}</span>
      </summary>
      <ShapeFrame text={text} title={shape.name} copyable compact className="mt-2 max-h-96" />
      {shape.published && (
        <a className="mt-1.5 inline-block text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground" href={shape.published} target="_blank" rel="noreferrer">
          The app publishes this shape
        </a>
      )}
    </details>
  );
}
