import { useShapeLang } from "@/lib/shape-lang-context";
import { SHAPE_LANGS } from "@/lib/shapes";
import { cn } from "@/lib/utils";

// LinkML / SHACL / ShEx: one choice for every shape on the site.
export function ShapeLangToggle({ className }: { className?: string }) {
  const { lang, setLang } = useShapeLang();
  return (
    <div role="group" aria-label="Shape notation" className={cn("flex shrink-0 items-center gap-1 rounded-full bg-secondary p-1", className)}>
      {SHAPE_LANGS.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          onClick={() => setLang(key)}
          aria-pressed={lang === key}
          title={`Show shapes as ${label}`}
          className={cn(
            "h-7 rounded-full px-2.5 text-xs font-medium transition-colors",
            lang === key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
