// The nudge popup's illustration (update v6, file 01): an original drawing in the friendly
// line-art style of the owner's reference: a little bell with a simple face, mid-ring, a star
// above it, swirls and sparkles around. Made for the dark card: light strokes and ONE soft
// accent colour (the warm yellow of "waiting"). The bell rocks gently; still under reduced motion.

export function NudgeArt({ className = '' }) {
  return (
    <svg className={`nudge-art ${className}`} viewBox="0 0 240 190" width="240" height="190" fill="none" aria-hidden="true" focusable="false">
      <g stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        {/* the star above */}
        <path
          className="nudge-art-star"
          d="M120 6l5.6 11.6 12.8 1.8-9.3 9 2.2 12.7L120 35l-11.3 6.1 2.2-12.7-9.3-9 12.8-1.8z"
          fill="var(--nudge-accent)"
        />

        {/* swirls, left and right */}
        <path d="M51 100c-9-1-15-8-14-16 1-7 8-12 15-10 6 1 9 7 8 12-1 4-5 7-9 6-3-1-5-4-4-7" opacity="0.75" />
        <path d="M58 62c-5-1-8-5-7-9 1-4 5-6 9-5 3 1 5 4 4 7" opacity="0.55" />
        <path d="M189 100c9-1 15-8 14-16-1-7-8-12-15-10-6 1-9 7-8 12 1 4 5 7 9 6 3-1 5-4 4-7" opacity="0.75" />
        <path d="M182 62c5-1 8-5 7-9-1-4-5-6-9-5-3 1-5 4-4 7" opacity="0.55" />

        {/* sparkles */}
        <path d="M30 128v10M25 133h10" opacity="0.8" />
        <path d="M210 128v10M205 133h10" opacity="0.8" />
        <path d="M72 30v6M69 33h6" opacity="0.5" />
        <path d="M168 30v6M165 33h6" opacity="0.5" />

        {/* the bell */}
        <g className="nudge-art-bell">
          {/* the loop on top */}
          <path d="M112 58a8 8 0 0 1 16 0" />
          {/* body */}
          <path
            d="M120 58c-22 0-37 16-37 39v22c0 8-4 14-10 19-3 3-1 8 3 8h88c4 0 6-5 3-8-6-5-10-11-10-19V97c0-23-15-39-37-39z"
            fill="var(--nudge-surface)"
          />
          {/* the soft highlight */}
          <path d="M96 84c3-8 9-13 16-15" stroke="var(--nudge-accent)" opacity="0.9" />
          {/* the rim */}
          <path d="M80 133h80" opacity="0.5" />
          {/* face: two eyes and a small smile */}
          <path d="M106 104v.5M134 104v.5" strokeWidth="5.5" />
          <path d="M112 116c5 5 11 5 16 0" />
          <path d="M97 113h4M139 113h4" stroke="var(--nudge-accent)" opacity="0.9" />
          {/* the clapper */}
          <path d="M111 146c0 6 4 10 9 10s9-4 9-10" fill="var(--nudge-accent)" />
        </g>

        {/* ringing lines */}
        <path className="nudge-art-ring" d="M62 118c-4 5-6 10-6 16M52 110c-6 7-9 15-9 24" opacity="0.6" />
        <path className="nudge-art-ring" d="M178 118c4 5 6 10 6 16M188 110c6 7 9 15 9 24" opacity="0.6" />
      </g>
    </svg>
  );
}
