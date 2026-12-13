// Primer's mark, as Waypoint shows it beside Practice in Primer: the apps' tile and page with a
// question mark, in Primer's moss green (apps/primer draws the same).
export function PrimerMark(props: { className?: string }) {
  return (
    <svg viewBox="100 100 824 824" aria-hidden className={props.className}>
      <rect x="100" y="100" width="824" height="824" rx="185.4" fill="#4E6B2A" />
      <rect
        x="256.56"
        y="256.56"
        width="510.88"
        height="510.88"
        rx="85.828"
        fill="#fff"
      />
      <path
        d="M437 450 A75 75 0 1 1 548 516 Q512 536 512 572"
        stroke="#4E6B2A"
        strokeWidth="57.68"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="512" cy="652" r="33" fill="#4E6B2A" />
    </svg>
  );
}
