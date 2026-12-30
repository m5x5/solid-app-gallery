/** Data source: a pod, open on one side, and the data linked out of it. The hexagon is Solid's, the filled node and the ring
 *  are RDF's subject and object. On Lucide's grid. Pointed at (or at a control with the class `group` around it), the link
 *  is drawn once more (src/index.css). */
export const DataSourceIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M13 5H7.65a2 2 0 0 0-1.73 1L2.45 12a2 2 0 0 0 0 2l3.47 6a2 2 0 0 0 1.73 1h6.7a2 2 0 0 0 1.73-1l3.47-6a2 2 0 0 0 0-2L19 11" />
    <circle cx="11" cy="13" r="2.25" fill="currentColor" stroke="none" />
    <path className="pod-link" pathLength={1} d="M11 13l6.3-6.3" />
    <circle className="pod-ring" cx="19" cy="5" r="2.4" />
  </svg>
);
