// ============================================
// JPID PUBLIC SCHOOL — Student Corner Illustrations
// Modern, crisp SVG illustrations matching reference visual style
// ============================================

/**
 * 4x3 Dot Matrix Pattern displayed at the top-right of each card
 */
export function CardDotPattern({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`student-corner-card__dots ${className}`}
      width="42"
      height="28"
      viewBox="0 0 42 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="4" cy="4" r="1.5" fill="currentColor" opacity="0.35" />
      <circle cx="16" cy="4" r="1.5" fill="currentColor" opacity="0.35" />
      <circle cx="28" cy="4" r="1.5" fill="currentColor" opacity="0.35" />
      <circle cx="40" cy="4" r="1.5" fill="currentColor" opacity="0.35" />

      <circle cx="4" cy="14" r="1.5" fill="currentColor" opacity="0.5" />
      <circle cx="16" cy="14" r="1.5" fill="currentColor" opacity="0.5" />
      <circle cx="28" cy="14" r="1.5" fill="currentColor" opacity="0.5" />
      <circle cx="40" cy="14" r="1.5" fill="currentColor" opacity="0.5" />

      <circle cx="4" cy="24" r="1.5" fill="currentColor" opacity="0.35" />
      <circle cx="16" cy="24" r="1.5" fill="currentColor" opacity="0.35" />
      <circle cx="28" cy="24" r="1.5" fill="currentColor" opacity="0.35" />
      <circle cx="40" cy="24" r="1.5" fill="currentColor" opacity="0.35" />
    </svg>
  );
}

/**
 * Card 1 — Attendance Illustration
 * Calendar with dates and glowing checkmark badge
 */
export function AttendanceIllustration() {
  return (
    <div className="student-corner-illu student-corner-illu--attendance" aria-hidden="true">
      <svg
        viewBox="0 0 150 130"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="student-corner-illu__svg"
      >
        <defs>
          {/* Blue ambient glow */}
          <radialGradient id="att-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.35" />
            <stop offset="60%" stopColor="#1d4ed8" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0" />
          </radialGradient>

          {/* Calendar body gradient */}
          <linearGradient id="att-cal-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="40%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>

          {/* Header strip */}
          <linearGradient id="att-head-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#1e40af" />
            <stop offset="100%" stopColor="#172554" />
          </linearGradient>

          {/* Checkmark circle gradient */}
          <linearGradient id="att-check-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="50%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>

          {/* Check shadow filter */}
          <filter id="att-check-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="4" stdDeviation="6" floodColor="#38bdf8" floodOpacity="0.45" />
          </filter>
        </defs>

        {/* Ambient Glow */}
        <circle cx="85" cy="65" r="55" fill="url(#att-glow)" />

        {/* Concentric Decorative Arcs */}
        <path
          d="M 125 10 A 65 65 0 0 1 145 75"
          stroke="#60a5fa"
          strokeWidth="1"
          strokeOpacity="0.2"
          strokeDasharray="4 4"
        />
        <path
          d="M 110 20 A 50 50 0 0 1 130 80"
          stroke="#60a5fa"
          strokeWidth="1"
          strokeOpacity="0.15"
        />

        {/* Shadow behind calendar */}
        <rect
          x="32"
          y="28"
          width="74"
          height="80"
          rx="12"
          fill="#000000"
          fillOpacity="0.35"
          transform="rotate(-2 69 68)"
        />

        {/* Main Calendar Card */}
        <g transform="rotate(-2 69 68)">
          {/* Calendar Body */}
          <rect
            x="30"
            y="24"
            width="74"
            height="80"
            rx="12"
            fill="url(#att-cal-grad)"
            stroke="#60a5fa"
            strokeWidth="1.2"
            strokeOpacity="0.4"
          />

          {/* Header Bar */}
          <path
            d="M 30 36 C 30 29.37 35.37 24 42 24 L 92 24 C 98.63 24 104 29.37 104 36 L 104 42 L 30 42 Z"
            fill="url(#att-head-grad)"
          />

          {/* Binder Rings */}
          <rect x="46" y="19" width="5" height="10" rx="2.5" fill="#e2e8f0" />
          <rect x="47" y="20" width="3" height="4" rx="1.5" fill="#ffffff" />

          <rect x="83" y="19" width="5" height="10" rx="2.5" fill="#e2e8f0" />
          <rect x="84" y="20" width="3" height="4" rx="1.5" fill="#ffffff" />

          {/* Calendar Grid — 3 rows of 4 days */}
          {/* Row 1 */}
          <rect x="40" y="50" width="10" height="9" rx="2.5" fill="#3b82f6" fillOpacity="0.3" />
          <rect x="55" y="50" width="10" height="9" rx="2.5" fill="#38bdf8" fillOpacity="0.8" />
          <rect x="70" y="50" width="10" height="9" rx="2.5" fill="#3b82f6" fillOpacity="0.4" />
          <rect x="85" y="50" width="10" height="9" rx="2.5" fill="#38bdf8" fillOpacity="0.75" />

          {/* Row 2 */}
          <rect x="40" y="64" width="10" height="9" rx="2.5" fill="#38bdf8" fillOpacity="0.7" />
          <rect x="55" y="64" width="10" height="9" rx="2.5" fill="#3b82f6" fillOpacity="0.3" />
          <rect x="70" y="64" width="10" height="9" rx="2.5" fill="#38bdf8" fillOpacity="0.85" />
          <rect x="85" y="64" width="10" height="9" rx="2.5" fill="#3b82f6" fillOpacity="0.35" />

          {/* Row 3 */}
          <rect x="40" y="78" width="10" height="9" rx="2.5" fill="#3b82f6" fillOpacity="0.4" />
          <rect x="55" y="78" width="10" height="9" rx="2.5" fill="#38bdf8" fillOpacity="0.7" />
          <rect x="70" y="78" width="10" height="9" rx="2.5" fill="#3b82f6" fillOpacity="0.3" />
          <rect x="85" y="78" width="10" height="9" rx="2.5" fill="#3b82f6" fillOpacity="0.2" />
        </g>

        {/* Floating Checkmark Badge */}
        <g filter="url(#att-check-glow)">
          <circle
            cx="106"
            cy="86"
            r="19"
            fill="url(#att-check-grad)"
            stroke="#38bdf8"
            strokeWidth="2"
          />
          {/* Inner soft ring */}
          <circle cx="106" cy="86" r="16" stroke="#93c5fd" strokeWidth="0.8" strokeOpacity="0.4" />
          {/* Checkmark path */}
          <path
            d="M 98 86 L 103.5 91.5 L 114 80.5"
            stroke="#ffffff"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
}

/**
 * Card 2 — Results Illustration
 * Report card document with prominent glowing "A+" accent
 */
export function ResultsIllustration() {
  return (
    <div className="student-corner-illu student-corner-illu--results" aria-hidden="true">
      <svg
        viewBox="0 0 150 130"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="student-corner-illu__svg"
      >
        <defs>
          {/* Amber / blue glow */}
          <radialGradient id="res-glow" cx="60%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3" />
            <stop offset="60%" stopColor="#1e3a8a" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>

          {/* Primary sheet gradient */}
          <linearGradient id="res-sheet-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="45%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>

          {/* Under sheet gradient */}
          <linearGradient id="res-under-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#090d16" />
          </linearGradient>

          {/* A+ Gold Glow Filter */}
          <filter id="res-gold-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="5" floodColor="#f59e0b" floodOpacity="0.65" />
          </filter>
        </defs>

        {/* Ambient Glow */}
        <circle cx="85" cy="65" r="55" fill="url(#res-glow)" />

        {/* Concentric Decorative Arcs */}
        <path
          d="M 120 15 A 60 60 0 0 1 140 85"
          stroke="#60a5fa"
          strokeWidth="1"
          strokeOpacity="0.2"
          strokeDasharray="4 4"
        />
        <path
          d="M 105 25 A 45 45 0 0 1 125 80"
          stroke="#60a5fa"
          strokeWidth="1"
          strokeOpacity="0.15"
        />

        {/* Under Sheet (offset behind to the left) */}
        <rect
          x="34"
          y="28"
          width="62"
          height="82"
          rx="10"
          fill="url(#res-under-grad)"
          stroke="#1e3a8a"
          strokeWidth="1"
          transform="rotate(-8 65 69)"
          opacity="0.85"
        />

        {/* Main Sheet (front) */}
        <g transform="rotate(3 72 68)">
          {/* Drop shadow */}
          <rect
            x="42"
            y="23"
            width="68"
            height="86"
            rx="11"
            fill="#000000"
            fillOpacity="0.35"
          />

          {/* Main Paper Sheet */}
          <rect
            x="40"
            y="20"
            width="68"
            height="86"
            rx="11"
            fill="url(#res-sheet-grad)"
            stroke="#60a5fa"
            strokeWidth="1.2"
            strokeOpacity="0.4"
          />

          {/* Top header fold/accent */}
          <path
            d="M 40 31 C 40 24.92 44.92 20 51 20 L 97 20 C 103.08 20 108 24.92 108 31 L 108 33 L 40 33 Z"
            fill="#3b82f6"
            fillOpacity="0.4"
          />

          {/* Report Lines */}
          <rect x="49" y="44" width="28" height="4" rx="2" fill="#93c5fd" fillOpacity="0.5" />
          <rect x="49" y="54" width="46" height="4" rx="2" fill="#60a5fa" fillOpacity="0.4" />
          <rect x="49" y="64" width="50" height="4" rx="2" fill="#60a5fa" fillOpacity="0.35" />
          <rect x="49" y="74" width="42" height="4" rx="2" fill="#60a5fa" fillOpacity="0.3" />
          <rect x="49" y="84" width="34" height="4" rx="2" fill="#60a5fa" fillOpacity="0.25" />
        </g>

        {/* Floating Glowing "A+" Badge */}
        <g filter="url(#res-gold-glow)">
          <text
            x="94"
            y="48"
            fontFamily="'Outfit', 'Inter', system-ui, sans-serif"
            fontSize="27"
            fontWeight="900"
            fill="#f59e0b"
            letterSpacing="-0.5px"
          >
            A+
          </text>
          {/* Specular highlight on letter */}
          <text
            x="94"
            y="48"
            fontFamily="'Outfit', 'Inter', system-ui, sans-serif"
            fontSize="27"
            fontWeight="900"
            fill="#fef08a"
            letterSpacing="-0.5px"
            opacity="0.3"
          >
            A+
          </text>
        </g>
      </svg>
    </div>
  );
}

/**
 * Card 3 — Notices Illustration
 * Document/bulletin with a 3D-styled golden bell in front
 */
export function NoticesIllustration() {
  return (
    <div className="student-corner-illu student-corner-illu--notices" aria-hidden="true">
      <svg
        viewBox="0 0 150 130"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="student-corner-illu__svg"
      >
        <defs>
          {/* Blue/Amber Glow */}
          <radialGradient id="not-glow" cx="65%" cy="55%" r="50%">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.22" />
            <stop offset="45%" stopColor="#2563eb" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>

          {/* Bulletin paper gradient */}
          <linearGradient id="not-paper-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="50%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>

          {/* Bell Body Gold Gradient */}
          <linearGradient id="not-bell-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="25%" stopColor="#fbbf24" />
            <stop offset="70%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>

          {/* Bell Rim Gradient */}
          <linearGradient id="not-rim-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#b45309" />
            <stop offset="50%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>

          {/* Bell Glow Filter */}
          <filter id="not-bell-glow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="4" stdDeviation="7" floodColor="#f59e0b" floodOpacity="0.55" />
          </filter>
        </defs>

        {/* Ambient Glow */}
        <circle cx="85" cy="65" r="55" fill="url(#not-glow)" />

        {/* Concentric Decorative Arcs */}
        <path
          d="M 125 15 A 65 65 0 0 1 145 80"
          stroke="#60a5fa"
          strokeWidth="1"
          strokeOpacity="0.18"
          strokeDasharray="4 4"
        />
        <path
          d="M 110 25 A 50 50 0 0 1 130 85"
          stroke="#fbbf24"
          strokeWidth="1"
          strokeOpacity="0.2"
        />

        {/* Background Document / Bulletin Paper */}
        <g transform="rotate(-4 65 65)">
          {/* Shadow */}
          <rect
            x="34"
            y="24"
            width="64"
            height="84"
            rx="10"
            fill="#000000"
            fillOpacity="0.35"
          />

          {/* Main Paper Sheet */}
          <rect
            x="32"
            y="21"
            width="64"
            height="84"
            rx="10"
            fill="url(#not-paper-grad)"
            stroke="#60a5fa"
            strokeWidth="1.2"
            strokeOpacity="0.35"
          />

          {/* Top header fold */}
          <path
            d="M 32 30 C 32 25 36 21 41 21 L 87 21 C 92 21 96 25 96 30 L 96 32 L 32 32 Z"
            fill="#3b82f6"
            fillOpacity="0.35"
          />

          {/* Horizontal Text Lines */}
          <rect x="42" y="42" width="44" height="4" rx="2" fill="#93c5fd" fillOpacity="0.45" />
          <rect x="42" y="52" width="40" height="4" rx="2" fill="#60a5fa" fillOpacity="0.35" />
          <rect x="42" y="62" width="34" height="4" rx="2" fill="#60a5fa" fillOpacity="0.3" />
          <rect x="42" y="72" width="30" height="4" rx="2" fill="#60a5fa" fillOpacity="0.25" />
          <rect x="42" y="82" width="22" height="4" rx="2" fill="#60a5fa" fillOpacity="0.2" />
        </g>

        {/* Floating 3D Golden Bell in foreground */}
        <g filter="url(#not-bell-glow)">
          {/* Bell Crown / Top Ring */}
          <ellipse cx="107" cy="54" rx="4.5" ry="3.5" fill="#f59e0b" stroke="#fef08a" strokeWidth="1" />
          <rect x="105.5" y="56" width="3" height="3" fill="#d97706" />

          {/* Bell Body */}
          <path
            d="M 107 58 C 102 58 97 64 96 74 C 95 83 91 87 88 89 L 126 89 C 123 87 119 83 118 74 C 117 64 112 58 107 58 Z"
            fill="url(#not-bell-grad)"
          />

          {/* Specular Highlight Streak on Left Curve */}
          <path
            d="M 104 62 C 100 64 98 70 97 76 C 96 82 94 85 92 87"
            stroke="#ffffff"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeOpacity="0.65"
          />

          {/* Bell Bottom Rim */}
          <ellipse
            cx="107"
            cy="89"
            rx="19"
            ry="4.5"
            fill="url(#not-rim-grad)"
            stroke="#fef08a"
            strokeWidth="0.8"
          />

          {/* Bell Clapper / Striker */}
          <circle cx="107" cy="94" r="4" fill="#d97706" stroke="#fef08a" strokeWidth="1" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Card 4 — Fee Portal Illustration
 * Angled payment card in emerald green with golden EMV chip & glowing Indian Rupee (₹) coin
 */
export function FeePortalIllustration() {
  return (
    <div className="student-corner-illu student-corner-illu--fee" aria-hidden="true">
      <svg
        viewBox="0 0 155 130"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="student-corner-illu__svg"
      >
        <defs>
          {/* Emerald green glow */}
          <radialGradient id="fee-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.4" />
            <stop offset="60%" stopColor="#047857" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#022c22" stopOpacity="0" />
          </radialGradient>

          {/* Credit card emerald gradient */}
          <linearGradient id="fee-card-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#059669" />
            <stop offset="45%" stopColor="#065f46" />
            <stop offset="100%" stopColor="#022c22" />
          </linearGradient>

          {/* EMV chip gold gradient */}
          <linearGradient id="fee-chip-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>

          {/* Rupee coin amber gradient */}
          <linearGradient id="fee-coin-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fbbf24" />
            <stop offset="50%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#78350f" />
          </linearGradient>

          {/* Rupee Coin Glow Filter */}
          <filter id="fee-coin-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="4" stdDeviation="6" floodColor="#f59e0b" floodOpacity="0.55" />
          </filter>
        </defs>

        {/* Ambient Glow */}
        <circle cx="85" cy="65" r="55" fill="url(#fee-glow)" />

        {/* Concentric Decorative Arcs (Green) */}
        <path
          d="M 125 10 A 65 65 0 0 1 148 78"
          stroke="#34d399"
          strokeWidth="1"
          strokeOpacity="0.25"
          strokeDasharray="4 4"
        />
        <path
          d="M 112 20 A 50 50 0 0 1 132 85"
          stroke="#10b981"
          strokeWidth="1"
          strokeOpacity="0.2"
        />

        {/* Angled Payment Card */}
        <g transform="rotate(-8 68 62)">
          {/* Card shadow */}
          <rect
            x="24"
            y="32"
            width="82"
            height="52"
            rx="9"
            fill="#000000"
            fillOpacity="0.4"
          />

          {/* Card Body */}
          <rect
            x="22"
            y="28"
            width="82"
            height="52"
            rx="9"
            fill="url(#fee-card-grad)"
            stroke="#34d399"
            strokeWidth="1.2"
            strokeOpacity="0.55"
          />

          {/* Top subtle highlight sheen */}
          <path
            d="M 23 37 C 23 32 27 29 32 29 L 102 29 L 23 60 Z"
            fill="#ffffff"
            fillOpacity="0.08"
          />

          {/* EMV Chip */}
          <g transform="translate(32, 40)">
            <rect
              width="15"
              height="12"
              rx="2.5"
              fill="url(#fee-chip-grad)"
              stroke="#b45309"
              strokeWidth="0.6"
            />
            {/* Chip circuit lines */}
            <line x1="0" y1="6" x2="15" y2="6" stroke="#92400e" strokeWidth="0.6" />
            <line x1="5" y1="0" x2="5" y2="12" stroke="#92400e" strokeWidth="0.6" />
            <line x1="10" y1="0" x2="10" y2="12" stroke="#92400e" strokeWidth="0.6" />
          </g>

          {/* Embossed Card Number Lines / Dashes */}
          <rect x="32" y="60" width="10" height="2.5" rx="1" fill="#a7f3d0" fillOpacity="0.65" />
          <rect x="45" y="60" width="10" height="2.5" rx="1" fill="#a7f3d0" fillOpacity="0.65" />
          <rect x="58" y="60" width="10" height="2.5" rx="1" fill="#a7f3d0" fillOpacity="0.65" />
          <rect x="71" y="60" width="10" height="2.5" rx="1" fill="#a7f3d0" fillOpacity="0.65" />

          {/* Cardholder name line placeholder */}
          <rect x="32" y="69" width="24" height="2" rx="1" fill="#6ee7b7" fillOpacity="0.4" />
        </g>

        {/* Floating Indian Rupee Coin (₹) */}
        <g filter="url(#fee-coin-glow)">
          {/* Outer Gold Ring */}
          <circle
            cx="112"
            cy="84"
            r="19"
            fill="url(#fee-coin-grad)"
            stroke="#fbbf24"
            strokeWidth="2.2"
          />

          {/* Inner Coin Rim */}
          <circle
            cx="112"
            cy="84"
            r="16"
            stroke="#fef08a"
            strokeWidth="0.8"
            strokeOpacity="0.75"
          />

          {/* Rupee Symbol ₹ */}
          <text
            x="112"
            y="91"
            fontFamily="'Outfit', 'Inter', system-ui, sans-serif"
            fontSize="20"
            fontWeight="900"
            fill="#fef08a"
            textAnchor="middle"
          >
            ₹
          </text>
        </g>
      </svg>
    </div>
  );
}
