export function Stack() {
  return (
    <svg className="stack" aria-hidden="true" viewBox="0 0 410 170" fill="none">
      <defs>
        <linearGradient id="edge">
          <stop stopColor="#7369ec" />
          <stop offset=".5" stopColor="#9a94ff" />
          <stop offset=".51" stopColor="#665bde" />
          <stop offset="1" stopColor="#4840c3" />
        </linearGradient>
        <linearGradient id="surface" x2="1" y2="1">
          <stop stopColor="#b8b6ff" />
          <stop offset="1" stopColor="#5643e9" />
        </linearGradient>
        <pattern id="grid" width="52" height="26" patternUnits="userSpaceOnUse">
          <path d="M0 13 26 0 52 13 26 26Z" stroke="currentColor" strokeWidth=".65" />
        </pattern>
        <g id="tile">
          <path
            d="M-78 0V10 Q-78 14 -72 17 L-10 48 Q0 53 10 48 L72 17 Q78 14 78 10 V0Z"
            fill="url(#edge)"
          />
          <path
            d="M-72 -6 -10 -37 Q0 -42 10 -37 L72 -6 Q84 0 72 6 L10 37 Q0 42 -10 37 L-72 6 Q-84 0 -72 -6"
            stroke="#efefff"
            strokeWidth="1.6"
            fill="inherit"
          />
          <path
            d="M-60 17l9 4.5m3 1.5 3 1.5"
            stroke="white"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </g>
      </defs>
      <path fill="url(#grid)" d="M0 0H410V170H0z" opacity=".42" />
      <path
        d="M0 78 65 110 156 65M78 170 180 119M268 117 354 160M286 80 367 40 410 61M276 62 399 0M196 56 95 6 43 32"
        stroke="#9391fa"
        strokeWidth="1.4"
        strokeDasharray="4 4"
      />
      {[
        [65, 110],
        [367, 40],
        [354, 160],
        [144, 137],
        [95, 6],
        [327, 100],
        [99, 55],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="4.5" fill="#7970f2" stroke="white" strokeWidth="2" />
      ))}
      <g transform="translate(222 104)">
        <use href="#tile" fill="#b4b0ff" />
        <use href="#tile" y="-25" fill="#dad9ff" />
        <use href="#tile" y="-50" fill="url(#surface)" />
        <path
          d="M-36 -49H-21L-15 -59 -5 -40 7 -64 16 -49H35"
          stroke="white"
          strokeWidth="5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
