import React from 'react';

interface LogoProps {
  className?: string;
  variant?: 'full' | 'mark' | 'horizontal';
  inverted?: boolean;
}

export const ThriveFlourishLogo: React.FC<LogoProps> = ({
  className = 'h-10',
  variant = 'full',
  inverted = false,
}) => {
  const textColor = inverted ? '#F8FAFC' : '#1E293B';
  const treeColor = inverted ? '#D8B4FE' : '#7E22CE';
  const subtleColor = inverted ? '#94A3B8' : '#64748B';

  if (variant === 'mark') {
    return (
      <svg
        viewBox="0 0 100 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-label="Thrive & Flourish Emblem"
      >
        {/* Central Root/Trunk line */}
        <line x1="50" y1="110" x2="50" y2="45" stroke={treeColor} strokeWidth="2.5" strokeLinecap="round" />

        {/* Botanical Tree Crown Leaves & Branches */}
        {/* Main Central Crown */}
        <path d="M50 45 L50 16" stroke={treeColor} strokeWidth="2.2" strokeLinecap="round" />
        <ellipse cx="50" cy="12" rx="2.5" ry="5.5" fill={treeColor} />
        
        {/* Branch Level 1 (Top) */}
        <path d="M50 24 C45 20 40 18 36 15" stroke={treeColor} strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <ellipse cx="34" cy="14" rx="2" ry="4" transform="rotate(-35 34 14)" fill={treeColor} />
        <ellipse cx="42" cy="18" rx="1.8" ry="3.5" transform="rotate(-25 42 18)" fill={treeColor} />

        <path d="M50 24 C55 20 60 18 64 15" stroke={treeColor} strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <ellipse cx="66" cy="14" rx="2" ry="4" transform="rotate(35 66 14)" fill={treeColor} />
        <ellipse cx="58" cy="18" rx="1.8" ry="3.5" transform="rotate(25 58 18)" fill={treeColor} />

        {/* Branch Level 2 (Mid-High) */}
        <path d="M50 32 C41 27 34 25 28 22" stroke={treeColor} strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <ellipse cx="26" cy="21" rx="2.2" ry="4.5" transform="rotate(-45 26 21)" fill={treeColor} />
        <ellipse cx="35" cy="24" rx="2" ry="3.8" transform="rotate(-35 35 24)" fill={treeColor} />
        <ellipse cx="43" cy="28" rx="1.8" ry="3.2" transform="rotate(-20 43 28)" fill={treeColor} />

        <path d="M50 32 C59 27 66 25 72 22" stroke={treeColor} strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <ellipse cx="74" cy="21" rx="2.2" ry="4.5" transform="rotate(45 74 21)" fill={treeColor} />
        <ellipse cx="65" cy="24" rx="2" ry="3.8" transform="rotate(35 65 24)" fill={treeColor} />
        <ellipse cx="57" cy="28" rx="1.8" ry="3.2" transform="rotate(20 57 28)" fill={treeColor} />

        {/* Branch Level 3 (Mid) */}
        <path d="M50 40 C38 34 28 34 20 30" stroke={treeColor} strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <ellipse cx="18" cy="29" rx="2.4" ry="4.8" transform="rotate(-55 18 29)" fill={treeColor} />
        <ellipse cx="28" cy="31" rx="2.2" ry="4" transform="rotate(-40 28 31)" fill={treeColor} />
        <ellipse cx="38" cy="35" rx="1.8" ry="3.5" transform="rotate(-25 38 35)" fill={treeColor} />

        <path d="M50 40 C62 34 72 34 80 30" stroke={treeColor} strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <ellipse cx="82" cy="29" rx="2.4" ry="4.8" transform="rotate(55 82 29)" fill={treeColor} />
        <ellipse cx="72" cy="31" rx="2.2" ry="4" transform="rotate(40 72 31)" fill={treeColor} />
        <ellipse cx="62" cy="35" rx="1.8" ry="3.5" transform="rotate(25 62 35)" fill={treeColor} />

        {/* Sub-branches with foliage spray */}
        <ellipse cx="30" cy="18" rx="1.8" ry="3.5" transform="rotate(-15 30 18)" fill={treeColor} />
        <ellipse cx="70" cy="18" rx="1.8" ry="3.5" transform="rotate(15 70 18)" fill={treeColor} />
        <ellipse cx="22" cy="24" rx="1.6" ry="3.2" transform="rotate(-30 22 24)" fill={treeColor} />
        <ellipse cx="78" cy="24" rx="1.6" ry="3.2" transform="rotate(30 78 24)" fill={treeColor} />
        <ellipse cx="44" cy="12" rx="1.6" ry="3" transform="rotate(-10 44 12)" fill={treeColor} />
        <ellipse cx="56" cy="12" rx="1.6" ry="3" transform="rotate(10 56 12)" fill={treeColor} />

        {/* Artistic Calligraphic Ampersand in center */}
        <path
          d="M62 68 C58 60 52 56 46 56 C39 56 34 61 34 68 C34 75 41 80 50 86 C40 92 32 98 32 105 C32 113 40 119 50 119 C61 119 69 111 68 101 C67 92 58 86 50 81 L64 96 C67 99 71 101 75 101"
          stroke={textColor}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
    );
  }

  // Full Horizontal Brand Display (Exact match to uploaded typography & tree motif)
  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <svg
        viewBox="0 0 540 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-auto max-w-full overflow-visible"
        aria-label="thrive & flourish logo"
      >
        {/* ================= CENTRAL TREE OF LIFE ================= */}
        <g id="tree-center">
          {/* Vertical central stem through ampersand down to root baseline */}
          <line x1="270" y1="46" x2="270" y2="114" stroke={treeColor} strokeWidth="2.4" strokeLinecap="round" />

          {/* Upper Trunk */}
          <line x1="270" y1="46" x2="270" y2="16" stroke={treeColor} strokeWidth="2.2" strokeLinecap="round" />
          <ellipse cx="270" cy="11" rx="2.5" ry="5.5" fill={treeColor} />

          {/* High Top Branches */}
          <path d="M270 24 C265 20 260 17 256 14" stroke={treeColor} strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="254" cy="13" rx="2" ry="4" transform="rotate(-35 254 13)" fill={treeColor} />
          <ellipse cx="262" cy="18" rx="1.8" ry="3.5" transform="rotate(-25 262 18)" fill={treeColor} />

          <path d="M270 24 C275 20 280 17 284 14" stroke={treeColor} strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="286" cy="13" rx="2" ry="4" transform="rotate(35 286 13)" fill={treeColor} />
          <ellipse cx="278" cy="18" rx="1.8" ry="3.5" transform="rotate(25 278 18)" fill={treeColor} />

          {/* Mid-Upper Branches */}
          <path d="M270 32 C260 26 252 24 246 20" stroke={treeColor} strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="244" cy="19" rx="2.2" ry="4.5" transform="rotate(-45 244 19)" fill={treeColor} />
          <ellipse cx="253" cy="23" rx="2" ry="3.8" transform="rotate(-35 253 23)" fill={treeColor} />
          <ellipse cx="262" cy="27" rx="1.8" ry="3.2" transform="rotate(-20 262 27)" fill={treeColor} />

          <path d="M270 32 C280 26 288 24 294 20" stroke={treeColor} strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="296" cy="19" rx="2.2" ry="4.5" transform="rotate(45 296 19)" fill={treeColor} />
          <ellipse cx="287" cy="23" rx="2" ry="3.8" transform="rotate(35 287 23)" fill={treeColor} />
          <ellipse cx="278" cy="27" rx="1.8" ry="3.2" transform="rotate(20 278 27)" fill={treeColor} />

          {/* Wide Lower Canopy Branches */}
          <path d="M270 41 C256 34 244 33 236 28" stroke={treeColor} strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="234" cy="27" rx="2.4" ry="4.8" transform="rotate(-55 234 27)" fill={treeColor} />
          <ellipse cx="245" cy="30" rx="2.2" ry="4" transform="rotate(-40 245 30)" fill={treeColor} />
          <ellipse cx="257" cy="34" rx="1.8" ry="3.5" transform="rotate(-25 257 34)" fill={treeColor} />

          <path d="M270 41 C284 34 296 33 304 28" stroke={treeColor} strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="306" cy="27" rx="2.4" ry="4.8" transform="rotate(55 306 27)" fill={treeColor} />
          <ellipse cx="295" cy="30" rx="2.2" ry="4" transform="rotate(40 295 30)" fill={treeColor} />
          <ellipse cx="283" cy="34" rx="1.8" ry="3.5" transform="rotate(25 283 34)" fill={treeColor} />

          {/* Delicate Outer Budding Leaves */}
          <ellipse cx="249" cy="15" rx="1.8" ry="3.5" transform="rotate(-15 249 15)" fill={treeColor} />
          <ellipse cx="291" cy="15" rx="1.8" ry="3.5" transform="rotate(15 291 15)" fill={treeColor} />
          <ellipse cx="238" cy="22" rx="1.6" ry="3.2" transform="rotate(-30 238 22)" fill={treeColor} />
          <ellipse cx="302" cy="22" rx="1.6" ry="3.2" transform="rotate(30 302 22)" fill={treeColor} />
          <ellipse cx="264" cy="9" rx="1.6" ry="3" transform="rotate(-10 264 9)" fill={treeColor} />
          <ellipse cx="276" cy="9" rx="1.6" ry="3" transform="rotate(10 276 9)" fill={treeColor} />
        </g>

        {/* ================= TYPOGRAPHY & CALLIGRAPHIC AMPERSAND ================= */}
        {/* Word: 'thrive' */}
        <text
          x="125"
          y="82"
          fill={textColor}
          fontFamily="'Cinzel', 'Playfair Display', 'Cormorant Garamond', 'Plus Jakarta Sans', serif"
          fontSize="48"
          fontWeight="500"
          letterSpacing="4"
          textAnchor="middle"
          className="select-none"
        >
          thrive
        </text>

        {/* Artistic Calligraphic Ampersand intertwining with the Tree */}
        <path
          d="M282 64 C278 57 272 54 266 54 C259 54 254 59 254 66 C254 74 261 79 270 85 C259 91 251 97 251 104 C251 112 259 118 270 118 C281 118 290 110 289 100 C288 91 278 85 270 80 L284 95 C288 99 294 102 300 101"
          stroke={textColor}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* Word: 'flourish' */}
        <text
          x="415"
          y="82"
          fill={textColor}
          fontFamily="'Cinzel', 'Playfair Display', 'Cormorant Garamond', 'Plus Jakarta Sans', serif"
          fontSize="48"
          fontWeight="500"
          letterSpacing="4"
          textAnchor="middle"
          className="select-none"
        >
          flourish
        </text>
      </svg>
    </div>
  );
};
