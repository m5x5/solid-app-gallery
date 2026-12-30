import { useEffect, useId, useRef, useState } from "react";

const HEXAGON = "M487.8 221.1Q508.0 256.0 487.8 290.9L402.2 439.3Q382.0 474.2 341.7 474.2L170.3 474.2Q130.0 474.2 109.8 439.3L24.2 290.9Q4.0 256.0 24.2 221.1L109.8 72.7Q130.0 37.8 170.3 37.8L341.7 37.8Q382.0 37.8 402.2 72.7Z";
const S = [
  "M118.46888 142.2328h117.53418c1.48316 0 2.65408-1.19695 2.65408-2.65409v-22.03928c0-14.6495-11.89132-26.54085-26.54081-26.54085h-70.56735c-20.5301-.026-37.15722 16.60105-37.15722 37.13115-.02594 7.83214 6.271 14.10306 14.07712 14.10306z",
  "M129.99592 239.60116H200.225c21.20663 0 38.43214-17.22551 38.43214-38.43214 0-7.07755-5.72449-12.82806-12.82806-12.82806H106.94184c-1.45715 0-2.55005 1.17091-2.55005 2.55v23.05408c-.02597 14.18112 11.47505 25.65612 25.60413 25.65612z",
  "M109.59592 139.3185l87.66275 87.66276c5.80255 5.80255 15.19592 5.80255 20.99847 0l15.19592-15.19592c5.80255-5.80255 5.80255-15.19591 0-20.99847l-87.63673-87.66275c-5.80255-5.80255-15.19592-5.80255-20.99847 0l-15.19592 15.19592c-5.8546 5.80255-5.8546 15.22194-.02602 20.99847z",
];

/** What is on a screen, drawn around 0,0: the S, an app with a list, an app with tiles. */
const PICTURES = [
  <g key="s" transform="translate(-171.5 -164)">
    {S.map((d) => (
      <path key={d} d={d} />
    ))}
  </g>,
  <g key="list">
    {[-72, -21, 30].map((y) => (
      <g key={y}>
        <rect x={-66} y={y} width={42} height={42} rx={12} />
        <rect x={-14} y={y + 7} width={80} height={28} rx={12} />
      </g>
    ))}
  </g>,
  <g key="tiles">
    <rect x={-66} y={-72} width={132} height={64} rx={16} />
    <rect x={-66} y={2} width={61} height={70} rx={16} />
    <rect x={5} y={2} width={61} height={70} rx={16} />
  </g>,
];

/** The places in the row, from the middle outwards: distance of the centre, width, height, corner. */
const SLOTS = [[0, 256, 437, 40], [235, 150, 360, 14], [420, 156, 300, 14], [600, 156, 260, 14]];
const TINTS = [100, 66, 38]; // share of violet, the rest is white

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Between two places everything changes evenly, so the gaps stay the same all through a swipe. */
const between = (list: number[], d: number) => {
  const i = Math.min(list.length - 2, Math.floor(d));
  return lerp(list[i], list[i + 1], Math.min(1, d - i));
};
const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const SWIPE = 480, STEP = 620; // ms: one swipe, and from one to the next

/** The gallery's logo: Solid's hexagon made of screens, the one you look at in the middle. This is the drawing for small
 *  sizes (up to 40 px); public/icons has the one for home screens. Pointed at (or at the link around it), it swipes once
 *  through its three screens and ends on the S again. */
export function GalleryMark({ className }: { className?: string }) {
  const clip = useId(), svg = useRef<SVGSVGElement>(null);
  const [pos, setPos] = useState(0);
  useEffect(() => {
    const el = svg.current?.closest("a, button") ?? svg.current;
    if (!el) return;
    let frame = 0;
    const play = (e: Event) => {
      if (frame || (e as PointerEvent).pointerType === "touch" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const began = performance.now();
      const tick = (now: number) => {
        const ms = Math.max(0, now - began), n = Math.floor(ms / STEP), done = n >= 3 || (n === 2 && ms - n * STEP >= SWIPE);
        setPos(done ? 0 : n + inOut(Math.min(1, (ms - n * STEP) / SWIPE)));
        frame = done ? 0 : requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    el.addEventListener("pointerenter", play);
    return () => {
      el.removeEventListener("pointerenter", play);
      cancelAnimationFrame(frame);
    };
  }, []);
  const middle = Math.round(pos);
  return (
    // The screens are not pointed at themselves: swapped under the pointer, they would count as entering again.
    <svg ref={svg} viewBox="0 0 512 512" className={className} style={{ pointerEvents: "none" }} aria-hidden="true">
      <clipPath id={clip}>
        <path d={HEXAGON} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {[-2, -1, 0, 1, 2].map((n) => {
          const k = middle + n, d = k - pos, far = Math.min(3, Math.abs(d));
          const [c, w, h, r] = [0, 1, 2, 3].map((i) => between(SLOTS.map((s) => s[i]), far));
          const x = 256 + Math.sign(d) * c, near = Math.max(0, 1 - far * 1.8);
          return (
            <g key={k}>
              <rect x={x - w / 2} y={256 - h / 2} width={w} height={h} rx={r} style={{ fill: `color-mix(in srgb, hsl(var(--brand)) ${between(TINTS, Math.min(2, far))}%, white)` }} />
              {near > 0 && (
                <g fill="#fff" opacity={near} transform={`translate(${x} 256) scale(${1.6 * Math.min(1, w / 256)})`}>
                  {PICTURES[((k % 3) + 3) % 3]}
                </g>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
