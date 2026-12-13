// Waypoint's mark: the app icon's tile and page with a route of three stops, in the ochre of
// the theme. The same drawing as assets/app-icon.svg, without its margin.
export function Mark(props: { className?: string }) {
  return (
    <svg viewBox="100 100 824 824" aria-hidden className={props.className}>
      <rect x="100" y="100" width="824" height="824" rx="185.4" fill="var(--brand)" />
      <rect
        x="256.56"
        y="256.56"
        width="510.88"
        height="510.88"
        rx="85.828"
        fill="var(--primary-foreground)"
      />
      <path
        d="M372 632 L512 412 L652 582"
        stroke="var(--brand)"
        strokeWidth="40"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="1 70"
        fill="none"
      />
      <circle cx="372" cy="632" r="44" fill="var(--brand)" />
      <circle cx="512" cy="412" r="44" fill="var(--brand)" />
      <circle
        cx="652"
        cy="582"
        r="44"
        fill="none"
        stroke="var(--brand)"
        strokeWidth="30"
      />
    </svg>
  );
}
