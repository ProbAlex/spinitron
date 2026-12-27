import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'client', 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

// Precision-machined Spinitron emblem: faceted roulette wheel compass with inlaid 12 o'clock diamond pointer
function buildLogoSvg({ maskable = false, size = 512 } = {}) {
  const pad = maskable ? 56 : 0;
  const rx = maskable ? 0 : 112;
  const cx = 256;
  const cy = 266;
  const outerR = maskable ? 156 : 196;
  const midR = maskable ? 132 : 166;
  const innerR = maskable ? 44 : 56;
  const pegR = maskable ? 145 : 182;

  const sectorColors = [
    '#C82337', '#201016', '#D97B29', '#201016',
    '#B51F33', '#201016', '#E59D3C', '#201016',
    '#C82337', '#201016', '#D97B29', '#201016',
  ];

  const sectors = sectorColors
    .map((fill, i) => {
      const a0 = ((i * 30 - 90) * Math.PI) / 180;
      const a1 = (((i + 1) * 30 - 90) * Math.PI) / 180;
      const x0 = cx + midR * Math.cos(a0);
      const y0 = cy + midR * Math.sin(a0);
      const x1 = cx + midR * Math.cos(a1);
      const y1 = cy + midR * Math.sin(a1);
      return `<path d="M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${midR} ${midR} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z" fill="${fill}" stroke="#F5C97B" stroke-width="${maskable ? 2 : 2.6}" stroke-opacity="0.72"/>`;
    })
    .join('\n    ');

  const pegs = Array.from({ length: 12 }, (_, i) => {
    const a = ((i * 30 - 90) * Math.PI) / 180;
    const px = cx + pegR * Math.cos(a);
    const py = cy + pegR * Math.sin(a);
    return `<circle cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="${maskable ? 4.4 : 5.5}" fill="url(#goldGrad)" stroke="#42180C" stroke-width="1.2"/>`;
  }).join('\n    ');

  const ptrTopY = cy - outerR - (maskable ? 16 : 24);
  const ptrTipY = cy - midR + (maskable ? 24 : 32);
  const ptrHalfW = maskable ? 18 : 23;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bgGrad" cx="50%" cy="32%" r="72%">
      <stop offset="0%" stop-color="#341119"/>
      <stop offset="55%" stop-color="#1D090E"/>
      <stop offset="100%" stop-color="#0E0407"/>
    </radialGradient>
    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF0C2"/>
      <stop offset="38%" stop-color="#E7B45A"/>
      <stop offset="72%" stop-color="#B97D28"/>
      <stop offset="100%" stop-color="#F6D48B"/>
    </linearGradient>
    <linearGradient id="rimDark" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#4A1D24"/>
      <stop offset="100%" stop-color="#19080B"/>
    </linearGradient>
    <radialGradient id="hubGrad" cx="38%" cy="32%" r="70%">
      <stop offset="0%" stop-color="#FFF5D4"/>
      <stop offset="45%" stop-color="#E5AE52"/>
      <stop offset="100%" stop-color="#8B5614"/>
    </radialGradient>
    <filter id="dropShadow" x="-15%" y="-15%" width="130%" height="130%">
      <feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000000" flood-opacity="0.52"/>
    </filter>
  </defs>

  <!-- App icon base -->
  <rect x="${pad ? 0 : 0}" y="0" width="512" height="512" rx="${rx}" fill="url(#bgGrad)"/>
  ${
    maskable
      ? ''
      : `<rect x="12" y="12" width="488" height="488" rx="102" fill="none" stroke="url(#goldGrad)" stroke-width="3" stroke-opacity="0.32"/>`
  }

  <!-- Outer machined bezel -->
  <g filter="url(#dropShadow)">
    <circle cx="${cx}" cy="${cy}" r="${outerR}" fill="url(#rimDark)" stroke="url(#goldGrad)" stroke-width="${maskable ? 9 : 11}"/>
    <circle cx="${cx}" cy="${cy}" r="${outerR - (maskable ? 14 : 18)}" fill="none" stroke="#F6D48B" stroke-opacity="0.28" stroke-width="2"/>
  </g>

  <!-- 12 Faceted roulette sectors -->
  <g>
    ${sectors}
  </g>

  <!-- Inner brass trim ring -->
  <circle cx="${cx}" cy="${cy}" r="${midR}" fill="none" stroke="url(#goldGrad)" stroke-width="${maskable ? 4.5 : 5.5}"/>

  <!-- 12 Machined outer pegs -->
  <g>
    ${pegs}
  </g>

  <!-- Precision center compass turret -->
  <circle cx="${cx}" cy="${cy}" r="${innerR}" fill="#17080B" stroke="url(#goldGrad)" stroke-width="${maskable ? 5 : 6}"/>
  <circle cx="${cx}" cy="${cy}" r="${innerR - (maskable ? 11 : 14)}" fill="url(#hubGrad)"/>
  <!-- 4-point compass star inside turret -->
  <path d="M ${cx} ${cy - innerR + 18} L ${cx + 9} ${cy - 9} L ${cx + innerR - 18} ${cy} L ${cx + 9} ${cy + 9} L ${cx} ${cy + innerR - 18} L ${cx - 9} ${cy + 9} L ${cx - innerR + 18} ${cy} L ${cx - 9} ${cy - 9} Z" fill="#2A0C12"/>
  <circle cx="${cx}" cy="${cy}" r="${maskable ? 6 : 7.5}" fill="#FFF1C9"/>

  <!-- 12 o'clock inlaid diamond pointer -->
  <g filter="url(#dropShadow)">
    <path d="M ${cx} ${ptrTopY} L ${cx + ptrHalfW} ${ptrTopY + 26} L ${cx} ${ptrTipY} L ${cx - ptrHalfW} ${ptrTopY + 26} Z" fill="url(#goldGrad)" stroke="#2A0D10" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M ${cx} ${ptrTopY + 12} L ${cx + ptrHalfW * 0.45} ${ptrTopY + 26} L ${cx} ${ptrTipY - 14} L ${cx - ptrHalfW * 0.45} ${ptrTopY + 26} Z" fill="#D92638"/>
  </g>
</svg>`;
}

const standardSvg = buildLogoSvg({ maskable: false, size: 512 });
const maskableSvg = buildLogoSvg({ maskable: true, size: 512 });

fs.writeFileSync(path.join(outDir, 'favicon.svg'), standardSvg, 'utf8');

const targets = [
  { name: 'icon-192.png', width: 192, svg: standardSvg },
  { name: 'icon-512.png', width: 512, svg: standardSvg },
  { name: 'icon-maskable-512.png', width: 512, svg: maskableSvg },
  { name: 'apple-touch-icon-180.png', width: 180, svg: maskableSvg },
  { name: 'apple-touch-icon-167.png', width: 167, svg: maskableSvg },
  { name: 'apple-touch-icon-152.png', width: 152, svg: maskableSvg },
];

for (const t of targets) {
  const resvg = new Resvg(t.svg, {
    fitTo: { mode: 'width', value: t.width },
  });
  const png = resvg.render().asPng();
  fs.writeFileSync(path.join(outDir, t.name), png);
  console.log(`Generated ${t.name} (${png.length} bytes)`);
}
