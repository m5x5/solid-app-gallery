/** "Open data here", the way the RSS mark says "feed here": waves going out from a source, but the source is a graph. The dot
 *  is linked to a second node on the outer wave, one RDF statement: subject, predicate, object. Drawn on Lucide's grid. */
export const DataSourceIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 4.5a15.5 15.5 0 0 1 8.2 2.35M17.15 11.8A15.5 15.5 0 0 1 19.5 20M4 11.5a8.5 8.5 0 0 1 2.9.5M12 17.1a8.5 8.5 0 0 1 .5 2.9M7.1 16.9l5.95-5.95" />
    <circle cx="5.5" cy="18.5" r="2.25" fill="currentColor" stroke="none" />
    <circle cx="14.8" cy="9.2" r="2.4" />
  </svg>
);
