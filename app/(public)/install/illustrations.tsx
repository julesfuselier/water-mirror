// Illustrations originales du guide d'installation (SVG en ligne, couleurs du thème via CSS).
// Décoratives : chaque étape est décrite en toutes lettres à côté.

const svgProps = { xmlns: 'http://www.w3.org/2000/svg', className: 'il', 'aria-hidden': true } as const;

function Device({ x, y, s = 1, children }: { x: number; y: number; s?: number; children?: React.ReactNode }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path className="il-device" d="M10 0h40l10 10v80l-10 10H10L0 90V10z" />
      <rect className="il-screen" x="9" y="14" width="42" height="62" rx="5" />
      <rect className="il-accent" x="58" y="34" width="4" height="20" rx="2" />
      {children}
    </g>
  );
}

export function MountIllustration() {
  return (
    <svg {...svgProps} viewBox="0 0 320 220">
      <rect className="il-wall" x="0" y="0" width="320" height="220" rx="18" />
      {/* tiles */}
      <path className="il-tile" d="M0 70h320M0 140h320M80 0v70M200 0v70M140 70v70M260 70v70M60 140v80M180 140v80M300 140v80" />
      {/* mixer tap */}
      <rect className="il-metal" x="70" y="40" width="150" height="26" rx="13" />
      <rect className="il-metal" x="88" y="22" width="18" height="22" rx="4" />
      <rect className="il-metal" x="184" y="22" width="18" height="22" rx="4" />
      <circle className="il-knob" cx="220" cy="53" r="17" />
      <rect className="il-metal" x="135" y="64" width="20" height="16" rx="3" />
      {/* flow meter, screwed under the tap outlet */}
      <rect className="il-device" x="129" y="80" width="32" height="40" rx="6" />
      <rect className="il-accent" x="129" y="92" width="32" height="6" />
      {/* hose */}
      <path className="il-hose" d="M145 120v26c0 30-30 34-60 40s-40 18-40 34" />
      {/* screw hint */}
      <path className="il-arrow" d="M110 92a34 12 0 1 0 70 0" />
      <path className="il-arrow-head" d="M180 92l-8-6m8 6l-9 3" />
      {/* clipped box with its cable */}
      <path className="il-cable" d="M161 108c20 0 30 10 44 18" />
      <Device x={205} y={96} s={0.9}>
        <text className="il-screen-text" x="30" y="48" textAnchor="middle">
          0,0
        </text>
        <text className="il-screen-small" x="30" y="60" textAnchor="middle">
          litres
        </text>
      </Device>
    </svg>
  );
}

function Phone({ x, y, children }: { x: number; y: number; children: React.ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect className="il-phone" x="0" y="0" width="128" height="200" rx="20" />
      <rect className="il-phone-screen" x="7" y="7" width="114" height="186" rx="14" />
      <rect className="il-phone-notch" x="46" y="12" width="36" height="8" rx="4" />
      {children}
    </g>
  );
}

function WifiIcon({ x, y, s = 1, className = 'il-wifi' }: { x: number; y: number; s?: number; className?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} className={className}>
      <path d="M0 6a14 14 0 0 1 20 0M3.5 9.5a9 9 0 0 1 13 0M7 13a4 4 0 0 1 6 0" />
      <circle cx="10" cy="16" r="1.6" />
    </g>
  );
}

export function SetupWifiIllustration() {
  return (
    <svg {...svgProps} viewBox="0 0 320 220">
      <rect className="il-bg" x="0" y="0" width="320" height="220" rx="18" />
      <Device x={24} y={60} s={1}>
        <WifiIcon x={20} y={34} s={1} className="il-wifi il-wifi-on" />
      </Device>
      {/* radio waves from the box */}
      <path className="il-waves" d="M96 92c8 8 8 24 0 32M106 84c13 13 13 35 0 48" />
      <Phone x={170} y={10}>
        <text className="il-phone-title" x="18" y="40">
          Wi-Fi
        </text>
        <rect className="il-row il-row-on" x="14" y="52" width="100" height="26" rx="8" />
        <text className="il-row-text il-row-text-on" x="22" y="69">
          WaterMirror-Setup
        </text>
        <rect className="il-row" x="14" y="84" width="100" height="22" rx="8" />
        <text className="il-row-text" x="22" y="99">
          Mon-Wi-Fi
        </text>
        <rect className="il-row" x="14" y="110" width="100" height="22" rx="8" />
        <text className="il-row-text" x="22" y="125">
          Voisin-5G
        </text>
        <path className="il-check" d="M96 160l8 8 14-16" />
      </Phone>
    </svg>
  );
}

export function HomeWifiIllustration() {
  return (
    <svg {...svgProps} viewBox="0 0 320 220">
      <rect className="il-bg" x="0" y="0" width="320" height="220" rx="18" />
      <Phone x={96} y={10}>
        <text className="il-phone-title" x="18" y="40">
          Water Mirror
        </text>
        <text className="il-row-text" x="18" y="62">
          Réseau du logement
        </text>
        <rect className="il-field" x="14" y="68" width="100" height="24" rx="7" />
        <text className="il-row-text il-strong" x="22" y="84">
          Mon-Wi-Fi ▾
        </text>
        <text className="il-row-text" x="18" y="110">
          Mot de passe
        </text>
        <rect className="il-field" x="14" y="116" width="100" height="24" rx="7" />
        <text className="il-row-text il-strong" x="22" y="133">
          ••••••••
        </text>
        <rect className="il-button" x="14" y="152" width="100" height="26" rx="13" />
        <text className="il-button-text" x="64" y="169" textAnchor="middle">
          Enregistrer
        </text>
      </Phone>
      <text className="il-url" x="160" y="214" textAnchor="middle">
        192.168.4.1
      </text>
    </svg>
  );
}

export function SyncIllustration() {
  return (
    <svg {...svgProps} viewBox="0 0 320 220">
      <rect className="il-bg" x="0" y="0" width="320" height="220" rx="18" />
      {/* shower drops */}
      <g className="il-drops">
        <path d="M60 40c4 6 7 10 7 13a7 7 0 0 1-14 0c0-3 3-7 7-13z" />
        <path d="M86 70c4 6 7 10 7 13a7 7 0 0 1-14 0c0-3 3-7 7-13z" />
        <path d="M52 100c4 6 7 10 7 13a7 7 0 0 1-14 0c0-3 3-7 7-13z" />
      </g>
      <Device x={110} y={40} s={1.3}>
        <WifiIcon x={42} y={18} s={0.45} className="il-wifi il-wifi-on" />
        <text className="il-screen-text" x="30" y="50" textAnchor="middle">
          12,4
        </text>
        <text className="il-screen-small" x="30" y="62" textAnchor="middle">
          litres
        </text>
      </Device>
      {/* cloud with check */}
      <path className="il-cloud" d="M236 120a18 18 0 0 1 4-35 24 24 0 0 1 46 6 15 15 0 0 1-2 29z" />
      <path className="il-check" d="M248 101l8 8 14-15" />
      <path className="il-waves" d="M200 110h22" strokeDasharray="4 6" />
    </svg>
  );
}

export function PairIllustration() {
  return (
    <svg {...svgProps} viewBox="0 0 320 220">
      <rect className="il-bg" x="0" y="0" width="320" height="220" rx="18" />
      <Device x={28} y={50} s={1.2}>
        <text className="il-screen-small" x="30" y="30" textAnchor="middle">
          Code
        </text>
        <text className="il-screen-code" x="30" y="44" textAnchor="middle">
          ABC123
        </text>
        <g className="il-qr" transform="translate(16 50)">
          <rect x="0" y="0" width="28" height="22" rx="2" />
          <path d="M3 3h7v7H3zM18 3h7v7h-7zM3 12h7v7H3zM13 13h3v3h-3zM18 14h3v5h-3zM13 3h2v6h-2z" />
        </g>
      </Device>
      <path className="il-waves" d="M116 112h40" strokeDasharray="4 6" />
      <Phone x={168} y={10}>
        <text className="il-phone-title" x="18" y="40">
          Relier un boîtier
        </text>
        <rect className="il-field" x="14" y="58" width="100" height="30" rx="8" />
        <text className="il-code" x="64" y="79" textAnchor="middle">
          ABC123
        </text>
        <rect className="il-button" x="14" y="100" width="100" height="26" rx="13" />
        <text className="il-button-text" x="64" y="117" textAnchor="middle">
          Relier
        </text>
        <text className="il-row-text" x="64" y="160" textAnchor="middle">
          ou QR code → /d/WM-04
        </text>
      </Phone>
    </svg>
  );
}
