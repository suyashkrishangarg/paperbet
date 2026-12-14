import React from 'react';
import type { GameId } from '../../engine/types';

export interface GameCoverStyle {
  gradient: string;
  accent: string;
  maxMult: string;
  art: React.ReactNode;
}

export const GAME_COVERS: Record<GameId, GameCoverStyle> = {
  dice: {
    gradient: 'linear-gradient(145deg, #0b2e52 0%, #10497d 55%, #0a1f36 100%)',
    accent: '#2ee6a6',
    maxMult: '9,900×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        <defs>
          <linearGradient id="diceGlow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2ee6a6" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#4da3ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle cx="90" cy="54" r="46" fill="url(#diceGlow)" />
        <rect x="24" y="88" width="132" height="10" rx="5" fill="#121319" stroke="#363a48" />
        <rect x="24" y="88" width="66" height="10" rx="5" fill="#2ee6a6" />
        <rect x="90" y="88" width="66" height="10" rx="5" fill="#ff5470" opacity="0.7" />
        <rect x="85" y="83" width="10" height="20" rx="3" fill="#fff" />
        <g transform="translate(50 24) rotate(-10)">
          <rect width="38" height="38" rx="8" fill="#252733" stroke="#4cc9f0" strokeWidth="1.5" />
          <circle cx="11" cy="11" r="3" fill="#fff" />
          <circle cx="27" cy="11" r="3" fill="#fff" />
          <circle cx="19" cy="19" r="3.2" fill="#2ee6a6" />
          <circle cx="11" cy="27" r="3" fill="#fff" />
          <circle cx="27" cy="27" r="3" fill="#fff" />
        </g>
        <g transform="translate(92 30) rotate(12)">
          <rect width="36" height="36" rx="8" fill="#1a1c25" stroke="#2ee6a6" strokeWidth="1.5" />
          <circle cx="11" cy="11" r="3" fill="#2ee6a6" />
          <circle cx="25" cy="25" r="3" fill="#2ee6a6" />
          <circle cx="18" cy="18" r="3" fill="#fff" />
        </g>
      </svg>
    ),
  },
  crash: {
    gradient: 'linear-gradient(145deg, #0b203a 0%, #163d6b 60%, #091728 100%)',
    accent: '#2ee6a6',
    maxMult: '1,000,000×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        <g stroke="#393e4f" strokeWidth="0.8" opacity="0.6">
          <line x1="20" y1="30" x2="160" y2="30" />
          <line x1="20" y1="55" x2="160" y2="55" />
          <line x1="20" y1="80" x2="160" y2="80" />
          <line x1="20" y1="98" x2="160" y2="98" />
        </g>
        <path d="M 22 96 Q 92 92 146 24 L 146 96 Z" fill="#2ee6a6" fillOpacity="0.14" />
        <path d="M 22 96 Q 92 92 146 24" fill="none" stroke="#2ee6a6" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="146" cy="24" r="5" fill="#fff" stroke="#2ee6a6" strokeWidth="3" />
        <rect x="44" y="22" width="62" height="22" rx="6" fill="rgba(10, 11, 15,0.85)" stroke="#2ee6a6" strokeWidth="1.2" />
        <text x="75" y="37" textAnchor="middle" fill="#2ee6a6" fontSize="11" fontWeight="800" fontFamily="monospace">
          2.00×+
        </text>
      </svg>
    ),
  },
  mines: {
    gradient: 'linear-gradient(145deg, #191b23 0%, #0f4c5c 55%, #081e26 100%)',
    accent: '#2ee6a6',
    maxMult: '5,000,000×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        {[0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => {
            const x = 44 + c * 32;
            const y = 18 + r * 30;
            const isGem = (r === 0 && c === 1) || (r === 1 && c === 2) || (r === 2 && c === 0);
            const isBomb = r === 1 && c === 0;
            return (
              <g key={`${r}-${c}`}>
                <rect
                  x={x}
                  y={y}
                  width="27"
                  height="25"
                  rx="5"
                  fill={isGem ? '#0f3822' : isBomb ? '#3f1522' : '#252732'}
                  stroke={isGem ? '#2ee6a6' : isBomb ? '#ff5470' : '#383b49'}
                  strokeWidth="1.3"
                />
                {isGem && (
                  <polygon
                    points={`${x + 13.5},${y + 5} ${x + 21},${y + 11} ${x + 13.5},${y + 20} ${x + 6},${y + 11}`}
                    fill="#2ee6a6"
                  />
                )}
                {isBomb && (
                  <>
                    <circle cx={x + 13.5} cy={y + 13.5} r="5.5" fill="#ff5470" />
                    <circle cx={x + 16} cy={y + 8} r="1.8" fill="#ffb347" />
                  </>
                )}
              </g>
            );
          })
        )}
      </svg>
    ),
  },
  plinko: {
    gradient: 'linear-gradient(145deg, #3c0a21 0%, #7d1538 58%, #210612 100%)',
    accent: '#ffb347',
    maxMult: '1,000×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((row) =>
          Array.from({ length: row + 3 }, (_, col) => {
            const count = row + 3;
            const x = 90 + (col - (count - 1) / 2) * 18;
            const y = 20 + row * 15;
            return <circle key={`${row}-${col}`} cx={x} cy={y} r="2.4" fill="#ffe6ef" opacity="0.85" />;
          })
        )}
        <circle cx="96" cy="39" r="5" fill="#2ee6a6" />
        <circle cx="82" cy="61" r="5" fill="#ffb347" />
        {[
          { x: 30, c: '#ff5470', t: '130×' },
          { x: 60, c: '#ff7b00', t: '9×' },
          { x: 90, c: '#ffb347', t: '2×' },
          { x: 120, c: '#ff7b00', t: '9×' },
          { x: 150, c: '#ff5470', t: '130×' },
        ].map((b) => (
          <g key={b.x}>
            <rect x={b.x - 13} y="89" width="26" height="16" rx="4" fill={b.c} />
            <text x={b.x} y="100" textAnchor="middle" fill="#0f1115" fontSize="8" fontWeight="900">
              {b.t}
            </text>
          </g>
        ))}
      </svg>
    ),
  },
  limbo: {
    gradient: 'linear-gradient(145deg, #0a2a3d 0%, #12577a 60%, #061823 100%)',
    accent: '#ffb347',
    maxMult: '1,000,000×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        <path d="M35 95 L98 32" stroke="#ffb347" strokeWidth="4" strokeLinecap="round" strokeDasharray="5 5" opacity="0.65" />
        <g transform="translate(106 24) rotate(45)">
          <path d="M0,-14 C8,-6 10,8 0,18 C-10,8 -8,-6 0,-14 Z" fill="#fff" />
          <circle cx="0" cy="0" r="3.5" fill="#2c78bf" />
          <path d="M-5,14 L0,24 L5,14 Z" fill="#ffb347" />
        </g>
        <rect x="44" y="64" width="92" height="28" rx="7" fill="rgba(10, 11, 15,0.82)" stroke="#ffb347" strokeWidth="1.2" />
        <text x="90" y="83" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="900" fontFamily="monospace">
          1.01× → 1M×
        </text>
      </svg>
    ),
  },
  keno: {
    gradient: 'linear-gradient(145deg, #0a2e2a 0%, #13615a 60%, #061a18 100%)',
    accent: '#aad6ff',
    maxMult: '1,000×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        {[0, 1, 2].map((r) =>
          [0, 1, 2, 3].map((c) => {
            const num = r * 4 + c + 1;
            const hit = [2, 5, 7, 11].includes(num);
            const picked = [4, 9].includes(num);
            const x = 36 + c * 28;
            const y = 21 + r * 27;
            return (
              <g key={num}>
                <rect
                  x={x}
                  y={y}
                  width="24"
                  height="22"
                  rx="5"
                  fill={hit ? '#2ee6a6' : picked ? '#2c78bf' : '#262935'}
                  stroke={hit ? '#9ef01a' : picked ? '#aad6ff' : '#33416e'}
                />
                <text
                  x={x + 12}
                  y={y + 15}
                  textAnchor="middle"
                  fill={hit ? '#072207' : '#fff'}
                  fontSize="10"
                  fontWeight="800"
                >
                  {num}
                </text>
              </g>
            );
          })
        )}
      </svg>
    ),
  },
  wheel: {
    gradient: 'linear-gradient(145deg, #063922 0%, #0d6639 60%, #052113 100%)',
    accent: '#ffb347',
    maxMult: '49.5×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        <circle cx="90" cy="60" r="38" fill="#0d2219" stroke="#2c5e42" strokeWidth="8" />
        <path d="M90 22 A38 38 0 0 1 128 60" fill="none" stroke="#2ee6a6" strokeWidth="8" />
        <path d="M128 60 A38 38 0 0 1 90 98" fill="none" stroke="#ffb347" strokeWidth="8" />
        <path d="M90 98 A38 38 0 0 1 52 60" fill="none" stroke="#8cc4ff" strokeWidth="8" />
        <path d="M52 60 A38 38 0 0 1 90 22" fill="none" stroke="#ff5470" strokeWidth="8" />
        <circle cx="90" cy="60" r="18" fill="#0f1115" stroke="#fff" strokeWidth="1.5" />
        <text x="90" y="64" textAnchor="middle" fill="#ffb347" fontSize="10.5" fontWeight="900">
          WHEEL
        </text>
        <polygon points="90,14 84,24 96,24" fill="#fff" />
      </svg>
    ),
  },
  hilo: {
    gradient: 'linear-gradient(145deg, #3b0815 0%, #861626 60%, #1d040a 100%)',
    accent: '#ffba08',
    maxMult: 'Uncapped',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        <g transform="translate(50 22) rotate(-8)">
          <rect width="42" height="58" rx="6" fill="#fff" />
          <text x="8" y="18" fill="#111" fontSize="13" fontWeight="900">A</text>
          <text x="21" y="42" textAnchor="middle" fill="#111" fontSize="22">♠</text>
        </g>
        <g transform="translate(88 26) rotate(8)">
          <rect width="42" height="58" rx="6" fill="#fff" stroke="#ffba08" strokeWidth="2" />
          <text x="8" y="18" fill="#d00000" fontSize="13" fontWeight="900">K</text>
          <text x="21" y="42" textAnchor="middle" fill="#d00000" fontSize="22">♥</text>
        </g>
        <rect x="46" y="88" width="40" height="17" rx="4" fill="#2ee6a6" />
        <text x="66" y="100" textAnchor="middle" fill="#052605" fontSize="9" fontWeight="900">HI ↑</text>
        <rect x="94" y="88" width="40" height="17" rx="4" fill="#ffb347" />
        <text x="114" y="100" textAnchor="middle" fill="#291700" fontSize="9" fontWeight="900">LO ↓</text>
      </svg>
    ),
  },
  diamonds: {
    gradient: 'linear-gradient(145deg, #06184a 0%, #0d4b8c 60%, #040d29 100%)',
    accent: '#90e0ef',
    maxMult: '50×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        {[
          { cx: 52, cy: 62, c: '#2ee6a6', s: 18 },
          { cx: 90, cy: 52, c: '#38bdf8', s: 26 },
          { cx: 128, cy: 64, c: '#84c2fc', s: 18 },
        ].map((g, i) => (
          <g key={i}>
            <polygon
              points={`${g.cx},${g.cy - g.s} ${g.cx + g.s * 0.85},${g.cy - g.s * 0.25} ${g.cx},${g.cy + g.s} ${g.cx - g.s * 0.85},${g.cy - g.s * 0.25}`}
              fill={g.c}
              fillOpacity="0.88"
              stroke="#fff"
              strokeWidth="1.2"
            />
          </g>
        ))}
        <text x="90" y="102" textAnchor="middle" fill="#90e0ef" fontSize="10" fontWeight="800">
          5 OF A KIND · 50×
        </text>
      </svg>
    ),
  },
  dragonTower: {
    gradient: 'linear-gradient(145deg, #3c1e0c 0%, #8a4b1d 60%, #1e0e05 100%)',
    accent: '#ffb703',
    maxMult: '256×+',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        {[0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => {
            const x = 44 + c * 32;
            const y = 20 + r * 28;
            const egg = (r === 2 && c === 1) || (r === 1 && c === 2) || (r === 0 && c === 0);
            return (
              <g key={`${r}-${c}`}>
                <rect
                  x={x}
                  y={y}
                  width="27"
                  height="22"
                  rx="5"
                  fill={egg ? '#5e320b' : '#2b180a'}
                  stroke={egg ? '#ffb703' : '#633c1e'}
                />
                {egg && <ellipse cx={x + 13.5} cy={y + 11} rx="6" ry="7.5" fill="#ffb703" />}
              </g>
            );
          })
        )}
      </svg>
    ),
  },
  slide: {
    gradient: 'linear-gradient(145deg, #0b3c49 0%, #166e69 60%, #072229 100%)',
    accent: '#7ff2c8',
    maxMult: '1,000,000×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        <rect x="20" y="38" width="42" height="44" rx="7" fill="#14161c" stroke="#373a46" />
        <text x="41" y="64" textAnchor="middle" fill="#b1bad3" fontSize="11" fontWeight="800">1.5×</text>
        <rect x="67" y="32" width="46" height="56" rx="8" fill="#0c3a25" stroke="#2ee6a6" strokeWidth="2" />
        <text x="90" y="65" textAnchor="middle" fill="#2ee6a6" fontSize="13" fontWeight="900">10×+</text>
        <rect x="118" y="38" width="42" height="44" rx="7" fill="#14161c" stroke="#373a46" />
        <text x="139" y="64" textAnchor="middle" fill="#b1bad3" fontSize="11" fontWeight="800">2.0×</text>
        <polygon points="90,22 85,30 95,30" fill="#ffb347" />
      </svg>
    ),
  },
  roulette: {
    gradient: 'linear-gradient(145deg, #103524 0%, #1f5c3e 60%, #091d14 100%)',
    accent: '#ffd166',
    maxMult: '36×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        <circle cx="90" cy="60" r="39" fill="#3a2312" stroke="#ffd166" strokeWidth="3" />
        <circle cx="90" cy="60" r="31" fill="none" stroke="#ff5470" strokeWidth="9" strokeDasharray="8 8" />
        <circle cx="90" cy="60" r="31" fill="none" stroke="#111" strokeWidth="9" strokeDasharray="8 8" strokeDashoffset="8" />
        <circle cx="90" cy="60" r="19" fill="#0f3822" stroke="#ffd166" strokeWidth="1.5" />
        <circle cx="110" cy="36" r="4" fill="#fff" />
        <text x="90" y="64" textAnchor="middle" fill="#ffd166" fontSize="11" fontWeight="900">36×</text>
      </svg>
    ),
  },
  blackjack: {
    gradient: 'linear-gradient(145deg, #131316 0%, #2c2d32 60%, #0c0c0e 100%)',
    accent: '#f9fafb',
    maxMult: '2.5×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        <g transform="translate(50 22) rotate(-10)">
          <rect width="46" height="64" rx="7" fill="#fff" />
          <text x="8" y="19" fill="#111" fontSize="14" fontWeight="900">A</text>
          <text x="23" y="45" textAnchor="middle" fill="#111" fontSize="24">♠</text>
        </g>
        <g transform="translate(82 26) rotate(9)">
          <rect width="46" height="64" rx="7" fill="#fff" stroke="#2ee6a6" strokeWidth="2" />
          <text x="8" y="19" fill="#111" fontSize="14" fontWeight="900">J</text>
          <text x="23" y="45" textAnchor="middle" fill="#111" fontSize="24">♣</text>
        </g>
        <rect x="116" y="18" width="32" height="20" rx="6" fill="#2ee6a6" />
        <text x="132" y="32" textAnchor="middle" fill="#062606" fontSize="11" fontWeight="900">21</text>
      </svg>
    ),
  },
  baccarat: {
    gradient: 'linear-gradient(145deg, #212338 0%, #43476d 60%, #131523 100%)',
    accent: '#ffd166',
    maxMult: '9×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        <rect x="26" y="26" width="54" height="66" rx="8" fill="#232631" stroke="#38bdf8" strokeWidth="1.8" />
        <text x="53" y="54" textAnchor="middle" fill="#38bdf8" fontSize="10" fontWeight="800">PLAYER</text>
        <text x="53" y="75" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="900">8</text>
        <rect x="100" y="26" width="54" height="66" rx="8" fill="#471625" stroke="#ff5470" strokeWidth="1.8" />
        <text x="127" y="54" textAnchor="middle" fill="#ff758f" fontSize="10" fontWeight="800">BANKER</text>
        <text x="127" y="75" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="900">9</text>
        <circle cx="90" cy="58" r="11" fill="#ffd166" />
        <text x="90" y="62" textAnchor="middle" fill="#2b1900" fontSize="9" fontWeight="900">VS</text>
      </svg>
    ),
  },
  videoPoker: {
    gradient: 'linear-gradient(145deg, #42080d 0%, #8e1e26 60%, #210407 100%)',
    accent: '#fff3b0',
    maxMult: '800×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        {['10', 'J', 'Q', 'K', 'A'].map((rank, i) => (
          <g key={rank} transform={`translate(${26 + i * 24} ${28 + Math.abs(i - 2) * 3})`}>
            <rect width="32" height="48" rx="5" fill="#fff" stroke="#ffd166" strokeWidth="1.2" />
            <text x="6" y="15" fill="#d00000" fontSize="10" fontWeight="900">{rank}</text>
            <text x="16" y="34" textAnchor="middle" fill="#d00000" fontSize="15">♥</text>
          </g>
        ))}
        <text x="90" y="99" textAnchor="middle" fill="#fff3b0" fontSize="9.5" fontWeight="900">
          ROYAL FLUSH · 800×
        </text>
      </svg>
    ),
  },
  flip: {
    gradient: 'linear-gradient(145deg, #4a2d13 0%, #98622b 60%, #291809 100%)',
    accent: '#fde68a',
    maxMult: '1,027,604×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        <circle cx="72" cy="58" r="28" fill="#ffb347" stroke="#fef3c7" strokeWidth="2.5" />
        <text x="72" y="65" textAnchor="middle" fill="#451a03" fontSize="22" fontWeight="900">★</text>
        <circle cx="112" cy="64" r="26" fill="#a0a2ac" stroke="#f4f4f6" strokeWidth="2.5" />
        <text x="112" y="70" textAnchor="middle" fill="#0f172a" fontSize="15" fontWeight="900">1.96×</text>
      </svg>
    ),
  },
  pump: {
    gradient: 'linear-gradient(145deg, #4d040b 0%, #b51221 60%, #240205 100%)',
    accent: '#ffccd5',
    maxMult: '3,203,384×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        <ellipse cx="90" cy="48" rx="34" ry="30" fill="#ff4d6d" stroke="#ffccd5" strokeWidth="2" />
        <text x="90" y="54" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="900" fontFamily="monospace">
          2.50×+
        </text>
        <rect x="74" y="84" width="32" height="14" rx="4" fill="#1d1e24" stroke="#ffb347" />
        <text x="90" y="94" textAnchor="middle" fill="#ffb347" fontSize="8" fontWeight="800">PUMP</text>
      </svg>
    ),
  },
  cases: {
    gradient: 'linear-gradient(145deg, #0b1c3d 0%, #1a3f86 60%, #050f24 100%)',
    accent: '#ffb347',
    maxMult: '10,000×',
    art: (
      <svg viewBox="0 0 180 120" className="cover-svg" aria-hidden="true">
        <polygon points="56,42 90,14 124,42" fill="#ffb347" fillOpacity="0.22" />
        <rect x="48" y="42" width="84" height="52" rx="9" fill="#12314d" stroke="#ffb347" strokeWidth="2" />
        <path d="M74 42 L74 34 L106 34 L106 42" fill="none" stroke="#ffb347" strokeWidth="3" />
        <rect x="82" y="59" width="16" height="12" rx="3" fill="#ffb347" />
      </svg>
    ),
  },
};
