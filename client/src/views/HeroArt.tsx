// VIEW layer: text-based SVG hero illustration (no image files, so the
// GitHub export is 100% text). Warm cream, tomato red, basil green and
// turmeric — a bowl of curry, flatbreads, tomatoes, basil and spice bowls.
// Purely decorative: the headline text sits beside it in Home.
export function HeroArt() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1200 420"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 h-full w-full"
      role="presentation"
    >
      <defs>
        <linearGradient id="hero-cream" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff6e9" />
          <stop offset="0.55" stopColor="#ffeedd" />
          <stop offset="1" stopColor="#ffe3c2" />
        </linearGradient>
        <linearGradient id="hero-curry" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2b04e" />
          <stop offset="1" stopColor="#e07b2a" />
        </linearGradient>
        <linearGradient id="hero-bowl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e0523d" />
          <stop offset="1" stopColor="#c23a28" />
        </linearGradient>
      </defs>

      <rect width="1200" height="420" fill="url(#hero-cream)" />

      {/* Sun arch behind the bowl */}
      <path d="M700 420V210a215 215 0 0 1 430 0v210Z" fill="#d64533" opacity="0.13" />
      <path d="M745 420V222a170 170 0 0 1 340 0v198Z" fill="#e9a13b" opacity="0.22" />
      <circle cx="915" cy="150" r="86" fill="#e9a13b" opacity="0.5" />

      {/* Scattered seeds / confetti, kept light behind the headline */}
      <g opacity="0.55">
        <circle cx="70" cy="60" r="7" fill="#e9a13b" />
        <circle cx="150" cy="38" r="5" fill="#2f7d3b" />
        <circle cx="250" cy="72" r="6" fill="#d64533" opacity="0.7" />
        <circle cx="360" cy="44" r="5" fill="#e9a13b" />
        <circle cx="470" cy="80" r="7" fill="#2f7d3b" opacity="0.7" />
        <circle cx="565" cy="40" r="5" fill="#d64533" opacity="0.7" />
        <circle cx="640" cy="96" r="6" fill="#e9a13b" />
        <path d="M110 130q10-14 24-12q-4 14-18 18q-8 2-6-6Z" fill="#2f7d3b" opacity="0.75" />
        <path d="M520 150q12-12 24-8q-6 13-20 15q-8 1-4-7Z" fill="#2f7d3b" opacity="0.6" />
      </g>

      {/* Table */}
      <path d="M0 420v-52q300-34 600-22t600 10v64Z" fill="#2f7d3b" opacity="0.16" />
      <ellipse cx="915" cy="378" rx="300" ry="26" fill="#2b1d16" opacity="0.08" />

      {/* Flatbread stack */}
      <g>
        <ellipse cx="688" cy="352" rx="92" ry="24" fill="#e8c491" />
        <ellipse cx="688" cy="340" rx="92" ry="24" fill="#f3d5a4" />
        <ellipse cx="688" cy="328" rx="88" ry="23" fill="#f8e3ba" />
        <g fill="#d9a55f">
          <circle cx="648" cy="324" r="6" /><circle cx="700" cy="318" r="5" />
          <circle cx="728" cy="332" r="6" /><circle cx="672" cy="336" r="4" />
        </g>
      </g>

      {/* Steam */}
      <g fill="none" stroke="#d64533" strokeWidth="7" strokeLinecap="round" opacity="0.45">
        <path d="M855 168q-14-22 0-42q14-20 0-40" />
        <path d="M915 158q-14-22 0-42q14-20 0-40" />
        <path d="M975 168q-14-22 0-42q14-20 0-40" />
      </g>

      {/* Curry bowl */}
      <g>
        <path d="M745 252h340q-8 96-88 124q-82 28-164 0q-80-28-88-124Z" fill="url(#hero-bowl)" />
        <path d="M745 252h340q-2 26-14 48H759q-12-22-14-48Z" fill="#b93424" opacity="0.55" />
        <ellipse cx="915" cy="252" rx="170" ry="34" fill="#fff6e9" />
        <ellipse cx="915" cy="250" rx="152" ry="28" fill="url(#hero-curry)" />
        <path d="M800 248q40-16 84-6t92 2" fill="none" stroke="#fff3d6" strokeWidth="7" strokeLinecap="round" opacity="0.8" />
        {/* Tomato chunks + peas in the curry */}
        <g>
          <circle cx="838" cy="246" r="13" fill="#d64533" />
          <circle cx="968" cy="240" r="11" fill="#d64533" />
          <circle cx="915" cy="258" r="10" fill="#c23a28" />
          <circle cx="878" cy="236" r="6" fill="#2f7d3b" />
          <circle cx="940" cy="254" r="6" fill="#2f7d3b" />
          <circle cx="1002" cy="252" r="6" fill="#2f7d3b" />
          <circle cx="806" cy="258" r="6" fill="#2f7d3b" />
        </g>
        {/* Basil leaves on top */}
        <g fill="#2f7d3b">
          <path d="M898 232q16-18 36-14q-4 20-24 26q-14 4-12-12Z" />
          <path d="M930 244q20-8 34 4q-12 14-32 10q-12-2-2-14Z" fill="#3c9950" />
        </g>
        {/* Bowl foot */}
        <rect x="862" y="382" width="106" height="14" rx="7" fill="#a52f20" />
      </g>

      {/* Tomatoes */}
      <g>
        <circle cx="1092" cy="338" r="40" fill="#d64533" />
        <circle cx="1078" cy="324" r="11" fill="#f0836f" opacity="0.8" />
        <path d="M1092 300l7 12 14-6-8 13 13 5-15 6-3 14-8-12-8 12-3-14-15-6 13-5-8-13 14 6Z" fill="#2f7d3b" />
        <circle cx="1036" cy="366" r="27" fill="#e0523d" />
        <path d="M1036 340l5 9 10-4-6 9 9 4-11 4-2 10-5-9-5 9-2-10-11-4 9-4-6-9 10 4Z" fill="#2f7d3b" />
      </g>

      {/* Lemon half */}
      <g>
        <path d="M596 384a34 34 0 0 1 68 0Z" fill="#e9a13b" />
        <path d="M604 384a26 26 0 0 1 52 0Z" fill="#f7d774" />
        <path d="M630 384v-24M612 384l10-20M648 384l-10-20" stroke="#fff6e9" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* Chilli */}
      <g>
        <path d="M1130 250q34 44 8 96q-6 12-18 8q-10-4-4-16q20-42-2-76q-6-10 4-14q8-3 12 2Z" fill="#c23a28" />
        <path d="M1124 244q4-16 20-22q4 14-8 24q-8 6-12-2Z" fill="#2f7d3b" />
      </g>

      {/* Spice bowls */}
      <g>
        <path d="M486 356h84q-4 30-42 30t-42-30Z" fill="#2f7d3b" />
        <ellipse cx="528" cy="356" rx="42" ry="9" fill="#e9a13b" />
        <path d="M506 352q22-16 44 0q-22 8-44 0Z" fill="#f2b04e" />
        <path d="M392 372h72q-4 26-36 26t-36-26Z" fill="#d64533" />
        <ellipse cx="428" cy="372" rx="36" ry="8" fill="#b93424" />
        <path d="M410 368q18-13 36 0q-18 7-36 0Z" fill="#d64533" />
      </g>

      {/* Basil sprig */}
      <g stroke="#2f7d3b" strokeWidth="5" strokeLinecap="round" fill="#3c9950">
        <path d="M640 300q-6-34 10-58" fill="none" />
        <path d="M646 262q-26-6-34-28q24-2 36 16q6 10-2 12Z" stroke="none" />
        <path d="M650 244q4-26 24-36q6 24-10 38q-10 8-14-2Z" stroke="none" fill="#2f7d3b" />
      </g>
    </svg>
  );
}
