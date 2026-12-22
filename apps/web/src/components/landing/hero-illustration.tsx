export function HeroIllustration({
  label,
  caption,
}: {
  readonly label: string;
  readonly caption: string;
}) {
  return (
    <figure className="relative">
      <div
        aria-hidden="true"
        className="absolute -inset-4 -z-10 rounded-3xl bg-primary/8 blur-2xl"
      />
      <div className="surface-card overflow-hidden rounded-xl">
        <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
              {label}
            </span>
          </div>
          <span className="ltr-numeric font-mono text-[10px] text-muted-foreground">E-01 / R3</span>
        </div>

        <div className="bg-surface p-3 sm:p-4">
          <svg viewBox="0 0 560 420" className="h-auto w-full" role="img" aria-label={label}>
            <defs>
              <pattern id="p01-hero-grid" width="28" height="28" patternUnits="userSpaceOnUse">
                <path
                  d="M 28 0 L 0 0 0 28"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.07"
                  strokeWidth="1"
                />
              </pattern>
            </defs>

            <rect width="560" height="420" fill="url(#p01-hero-grid)" />

            {/* Datum axes */}
            <g
              stroke="currentColor"
              strokeOpacity="0.25"
              strokeWidth="1"
              strokeDasharray="4 6"
              fill="none"
            >
              <path d="M 80 52 L 80 372" />
              <path d="M 52 80 L 508 80" />
            </g>

            {/* Highlighted structural bay */}
            <rect
              x="240"
              y="80"
              width="240"
              height="130"
              className="fill-primary/10 stroke-primary"
              strokeWidth="1.5"
            />
            <path
              d="M 240 80 L 480 210 M 480 80 L 240 210"
              className="stroke-primary/45"
              strokeWidth="1"
              strokeDasharray="5 5"
              fill="none"
            />

            {/* Plan envelope and partitions */}
            <g stroke="currentColor" strokeOpacity="0.75" strokeWidth="2" fill="none">
              <rect x="80" y="80" width="400" height="260" />
              <path d="M 240 80 L 240 340" />
              <path d="M 80 210 L 240 210" />
              <path d="M 400 210 L 480 210" strokeOpacity="0.45" />
            </g>

            {/* Stair flight */}
            <g stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" fill="none">
              <path d="M 420 280 L 460 280 L 460 320 L 420 320 Z" />
              <path d="M 428 280 L 428 320 M 436 280 L 436 320 M 444 280 L 444 320 M 452 280 L 452 320" />
            </g>
            <path
              d="M 440 320 L 440 288"
              className="stroke-primary"
              strokeWidth="1.5"
              fill="none"
              markerEnd="url(#p01-arrow)"
            />
            <defs>
              <marker
                id="p01-arrow"
                viewBox="0 0 8 8"
                refX="6"
                refY="4"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 0 0 L 8 4 L 0 8 Z" className="fill-primary" />
              </marker>
            </defs>

            {/* Structural nodes */}
            <g className="fill-surface stroke-primary" strokeWidth="1.5">
              {[
                [80, 80],
                [240, 80],
                [480, 80],
                [80, 210],
                [240, 210],
                [480, 210],
                [80, 340],
                [240, 340],
                [480, 340],
              ].map(([cx, cy]) => (
                <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4.5" />
              ))}
            </g>

            {/* Warning marker */}
            <g transform="translate(350 132)">
              <circle r="15" className="fill-warning/20 stroke-warning" strokeWidth="1.5" />
              <path
                d="M 0 -6 L 6.5 6 L -6.5 6 Z"
                className="fill-none stroke-warning"
                strokeWidth="1.5"
              />
              <path d="M 0 -1.5 L 0 2.5" className="stroke-warning" strokeWidth="1.5" />
              <circle cy="4.5" r="0.8" className="fill-warning" />
            </g>

            {/* Dimension lines */}
            <g stroke="currentColor" strokeOpacity="0.5" strokeWidth="1" fill="none">
              <path d="M 80 58 L 480 58" />
              <path d="M 80 52 L 80 64 M 480 52 L 480 64 M 240 52 L 240 64" />
              <path d="M 522 80 L 522 340" />
              <path d="M 516 80 L 528 80 M 516 340 L 528 340 M 516 210 L 528 210" />
            </g>
            <text
              x="280"
              y="48"
              textAnchor="middle"
              fontSize="10"
              fontFamily="var(--font-inter), monospace"
              className="fill-muted-foreground"
            >
              24.00 m
            </text>
            <text
              x="538"
              y="210"
              textAnchor="middle"
              fontSize="10"
              fontFamily="var(--font-inter), monospace"
              className="fill-muted-foreground"
              transform="rotate(90 538 210)"
            >
              16.00 m
            </text>

            {/* Grid bubbles */}
            <g
              className="fill-muted-foreground"
              fontSize="9"
              fontFamily="var(--font-inter), monospace"
            >
              <text x="80" y="382" textAnchor="middle">
                A
              </text>
              <text x="240" y="382" textAnchor="middle">
                B
              </text>
              <text x="480" y="382" textAnchor="middle">
                C
              </text>
              <text x="60" y="84" textAnchor="end">
                1
              </text>
              <text x="60" y="214" textAnchor="end">
                2
              </text>
              <text x="60" y="344" textAnchor="end">
                3
              </text>
            </g>

            {/* Detail callout */}
            <g transform="translate(396 36)">
              <rect
                width="82"
                height="22"
                rx="4"
                className="fill-surface stroke-border"
                strokeWidth="1"
              />
              <circle cx="12" cy="11" r="3" className="fill-primary" />
              <text
                x="21"
                y="14.5"
                fontSize="9"
                fontFamily="var(--font-inter), monospace"
                className="fill-muted-foreground"
              >
                B2 · 24
              </text>
            </g>
          </svg>
        </div>

        <figcaption className="flex items-center gap-2 border-t border-border bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
          <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
          <span>{caption}</span>
        </figcaption>
      </div>
    </figure>
  );
}
