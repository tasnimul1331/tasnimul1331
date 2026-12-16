import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'config.json');
const dataPath = path.join(__dirname, 'data', 'github.json');
const cardsDir = path.join(__dirname, 'cards');

const config = JSON.parse(await fs.readFile(configPath, 'utf8'));

// Load JetBrains Mono WOFF2 font buffers once for per-card subsetting
const fontDir = path.join(rootDir, 'node_modules', '@fontsource', 'jetbrains-mono', 'files');
const fontRegularBuf = await fs.readFile(path.join(fontDir, 'jetbrains-mono-latin-400-normal.woff2'));
const fontBoldBuf = await fs.readFile(path.join(fontDir, 'jetbrains-mono-latin-700-normal.woff2'));

// Build fast lookup map for simple-icons by slug
const iconBySlug = new Map();
for (const val of Object.values(simpleIcons)) {
  if (val && typeof val === 'object' && val.slug && val.path) {
    iconBySlug.set(val.slug, val);
  }
}

// Crisp fallback 24x24 icons for slugs not in simple-icons (e.g., LinkedIn)
const CUSTOM_ICONS = {
  java:
    'M8.851 18.56s-.917.534.653.714c1.902.218 2.874.187 4.969-.211 0 0 .552.346 1.321.646-4.699 2.013-10.633-.118-6.943-1.149M8.276 15.933s-1.028.761.542.924c2.032.209 3.636.227 6.413-.308 0 0 .384.389.987.602-5.679 1.661-12.007.13-7.942-1.218M13.116 11.475c1.158 1.333-.304 2.533-.304 2.533s2.939-1.518 1.589-3.418c-1.261-1.772-2.228-2.652 3.007-5.688 0-.001-8.216 2.051-4.292 6.573M19.33 20.504s.679.559-.747.991c-2.712.822-11.288 1.069-13.669.033-.856-.373.75-.89 1.254-.998.527-.114.828-.093.828-.093-.953-.671-6.156 1.317-2.643 1.887 9.58 1.553 17.462-.7 14.977-1.82M9.292 13.21s-4.362 1.036-1.544 1.412c1.189.159 3.561.123 5.77-.062 1.806-.152 3.618-.477 3.618-.477s-.637.272-1.098.587c-4.429 1.165-12.986.623-10.522-.568 2.082-1.006 3.776-.892 3.776-.892M17.116 17.584c4.503-2.34 2.421-4.589.968-4.285-.355.074-.515.138-.515.138s.132-.207.385-.297c2.875-1.011 5.086 2.981-.928 4.562 0-.001.07-.062.09-.118M14.401 0s2.494 2.494-2.365 6.33c-3.896 3.077-.888 4.832-.001 6.836-2.274-2.053-3.943-3.858-2.824-5.539 1.644-2.469 6.197-3.665 5.19-7.627M9.734 23.924c4.322.277 10.959-.153 11.116-2.198 0 0-.302.775-3.572 1.391-3.688.694-8.239.613-10.937.168 0-.001.553.457 3.393.639',
  linkedin:
    'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  repo:
    'M3 2.75A2.75 2.75 0 0 1 5.75 0h14.5a.75.75 0 0 1 .75.75v19.5a.75.75 0 0 1-.75.75H6.5a1.5 1.5 0 0 0-1.5 1.5v.25a.75.75 0 0 1-1.5 0V2.75zm2.75-1.25c-.69 0-1.25.56-1.25 1.25v16.12A2.99 2.99 0 0 1 6.5 18h13V1.5H5.75z',
  code:
    'M8.7 16.3a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4l4-4a1 1 0 1 1 1.4 1.4L5.42 11.6l3.29 3.29a1 1 0 0 1 0 1.41zm6.6 0a1 1 0 0 1 0-1.41l3.29-3.29-3.29-3.29a1 1 0 0 1 1.41-1.41l4 4a1 1 0 0 1 0 1.41l-4 4a1 1 0 0 1-1.41 0z',
};

// 5x7 Pixel Font (A-Z, 0-9, space, dot, hyphen)
const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
  '.': ['000', '000', '000', '000', '000', '010', '010'],
  '-': ['000', '000', '000', '111', '000', '000', '000'],
};

function esc(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function shortHash(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 7);
}

// Deterministic PRNG for clean repeatable contribution patterns
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatDateShort(iso) {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function wrapText(text, maxChars, maxLines = 2) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = '';
  for (let idx = 0; idx < words.length; idx++) {
    const w = words[idx];
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= maxChars) {
      cur = next;
    } else {
      if (lines.length === maxLines - 1) {
        const remaining = [cur, ...words.slice(idx)].filter(Boolean).join(' ');
        const trimmed = remaining.slice(0, Math.max(1, maxChars - 1)).replace(/[.,;:\s]+$/, '');
        lines.push(`${trimmed}…`);
        return lines;
      }
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

async function embedFonts(usedText) {
  const uniqueChars = [...new Set([...usedText, ' '])].join('');
  const [regSub, boldSub] = await Promise.all([
    subsetFont(fontRegularBuf, uniqueChars, { targetFormat: 'woff2' }),
    subsetFont(fontBoldBuf, uniqueChars, { targetFormat: 'woff2' }),
  ]);
  return `
    @font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 400;
      src: url(data:font/woff2;base64,${regSub.toString('base64')}) format('woff2');
    }
    @font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 700;
      src: url(data:font/woff2;base64,${boldSub.toString('base64')}) format('woff2');
    }
  `;
}

function makeEmptyGitHubData() {
  return {
    isSample: false,
    stats: { commits: 0, prs: 0, issues: 0, stars: 0, repos: 0, followers: 0 },
    languages: [],
    streak: {
      totalContributions: 0,
      current: { count: 0, start: null, end: null },
      longest: { count: 0, start: null, end: null },
      weeks: [],
    },
  };
}

async function loadGitHubData() {
  try {
    const raw = await fs.readFile(dataPath, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...parsed, isSample: false };
  } catch {
    return makeEmptyGitHubData();
  }
}

// Process avatar.jpg into a crisp 40x40 matrix with clean flood-filled background removal
async function buildPortraitGrid() {
  const avatarPath = path.resolve(rootDir, config.avatar);
  const meta = await sharp(avatarPath).metadata();
  const minSide = Math.min(meta.width, meta.height);
  const cropCfg = config.avatarCrop || { left: 0.14, top: 0.14, width: 0.72, height: 0.72 };
  const size = Math.round(minSide * cropCfg.width);
  const left = Math.max(0, Math.min(meta.width - size, Math.round((meta.width - size) / 2)));
  const top = Math.max(0, Math.min(meta.height - size, Math.round(meta.height * cropCfg.top)));

  const N = 40;
  const { data } = await sharp(avatarPath)
    .extract({ left, top, width: size, height: size })
    .resize(N, N, { kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const lum = new Float32Array(N * N);
  const sat = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    sat[i] = Math.max(r, g, b) - Math.min(r, g, b);
  }

  // BFS flood-fill from image edges to detect the plain light studio background
  const isBg = new Uint8Array(N * N);
  const queue = [];
  const trySeed = (x, y) => {
    const idx = y * N + x;
    if (!isBg[idx] && lum[idx] > 212 && sat[idx] < 26) {
      isBg[idx] = 1;
      queue.push(idx);
    }
  };
  for (let x = 0; x < N; x++) {
    trySeed(x, 0);
    trySeed(x, N - 1);
  }
  for (let y = 0; y < N; y++) {
    trySeed(0, y);
    trySeed(N - 1, y);
  }
  while (queue.length > 0) {
    const idx = queue.shift();
    const x = idx % N;
    const y = (idx - x) / N;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < N && ny >= 0 && ny < N) {
        const nIdx = ny * N + nx;
        if (!isBg[nIdx] && lum[nIdx] > 208 && sat[nIdx] < 28) {
          isBg[nIdx] = 1;
          queue.push(nIdx);
        }
      }
    }
  }

  // Contrast-stretch foreground pixels across 5th..95th percentiles for razor-sharp facial features
  const fgVals = [];
  for (let i = 0; i < N * N; i++) {
    if (!isBg[i]) fgVals.push(lum[i]);
  }
  fgVals.sort((a, b) => a - b);
  const pLow = fgVals[Math.floor(fgVals.length * 0.04)] ?? 20;
  const pHigh = fgVals[Math.floor(fgVals.length * 0.96)] ?? 220;
  const span = Math.max(1, pHigh - pLow);

  const grid = [];
  for (let y = 0; y < N; y++) {
    const row = [];
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (isBg[i]) {
        row.push({ bg: true, norm: 0 });
      } else {
        const norm = Math.max(0, Math.min(1, (lum[i] - pLow) / span));
        row.push({ bg: false, norm });
      }
    }
    grid.push(row);
  }
  return grid;
}

function getLogoPath(slug) {
  if (CUSTOM_ICONS[slug]) return CUSTOM_ICONS[slug];
  const icon = iconBySlug.get(slug);
  if (icon) return icon.path;
  return CUSTOM_ICONS.code;
}

function adaptIconColor(hexColor, mode, theme) {
  if (!hexColor) return theme.accent;
  const h = hexColor.replace('#', '');
  if (h.length !== 6) return hexColor;
  let r = parseInt(h.slice(0, 2), 16);
  let g = parseInt(h.slice(2, 4), 16);
  let b = parseInt(h.slice(4, 6), 16);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (mode === 'dark' && lum < 65) return '#E2E8F0';
  if (mode === 'light' && lum > 180) {
    // Darken bright cyan/yellow slightly so logos pop crisply on light tiles
    r = Math.round(r * 0.72);
    g = Math.round(g * 0.72);
    b = Math.round(b * 0.72);
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
  return `#${h}`;
}

function baseCardShell(W, H, t, titleText, ariaLabel, fontCss, extraCss, bodySvg, metaRight = '') {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(ariaLabel)}">
  <title>${esc(titleText)}</title>
  <style>
    ${fontCss}
    svg { font-family: 'JetBrains Mono', monospace; }
    .txt { fill: ${t.text}; }
    .mut { fill: ${t.muted}; }
    .acc { fill: ${t.accent}; }
    ${extraCss}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
      }
      .pb, .nl, .role-fade, .crow, .stile, .sblk, .snum, .lsq, .lleg, .cg, .sk, .ps, .pin, .pd, .lbtn, .fbar, .fdone {
        opacity: 1 !important;
        transform: none !important;
      }
      .bline { stroke-dashoffset: 0 !important; }
      .nb, .sweep { opacity: 0 !important; }
    }
  </style>
  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="16" fill="${t.card}" stroke="${t.border}" stroke-width="1"/>
  ${metaRight}
  ${bodySvg}
</svg>
`;
}

function sampleBadgeSvg(W, t, isSample) {
  if (!isSample) return '';
  const bw = 96;
  const bx = W - 36 - bw;
  return `
    <g>
      <rect x="${bx}" y="22" width="${bw}" height="22" rx="6" fill="${t.tile}" stroke="${t.tileBorder}" stroke-width="1"/>
      <text x="${bx + bw / 2}" y="36.5" text-anchor="middle" font-size="10.5" class="mut">Sample data</text>
    </g>
  `;
}

function cardHeaderStrip(label, cmd, t, y = 37) {
  return `
    <rect x="36" y="${y - 9}" width="9" height="9" rx="2" fill="${t.accent}"/>
    <text x="54" y="${y}" font-size="15" font-weight="700" class="txt">${esc(label)}</text>
    <text x="${54 + label.length * 9.6 + 14}" y="${y}" font-size="12.5" class="mut">${esc(cmd)}</text>
  `;
}

// ============================================================================
// 1. HEADER CARD (1280 x 420)
// ============================================================================
async function renderHeaderCard(mode, t, portraitGrid) {
  const W = 1280;
  const H = 420;
  const shortName = config.shortName.toUpperCase();
  const subTagline = 'B.Sc. in CSE (3.71 CGPA) · Building Mobile, Backend, ML & IoT Systems';
  const handle = `@${config.username}`;
  const usedText = `${config.role}${subTagline}${config.location}${handle}`;
  const fontCss = await embedFonts(usedText);

  // Build 40x40 pixel portrait on left (x=36..384, y=36..384)
  const N = 40;
  const pX0 = 36;
  const pY0 = 36;
  const pPitch = 8.7;
  const pSize = 7.3;
  const portraitRects = [];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const cell = portraitGrid[y][x];
      let shadeIdx = 0;
      if (!cell.bg) {
        if (mode === 'light') {
          // Darker features = higher shade index (deepest cobalt)
          shadeIdx = 1 + Math.round((1 - cell.norm) * 5);
        } else {
          // Brighter lit skin = higher shade index (glowing ice-blue); hair/glasses = deep rich blue > empty bg
          shadeIdx = 1 + Math.round(cell.norm * 5);
        }
      }
      const fill = t.portrait[shadeIdx];
      const bucket = Math.min(23, Math.floor(((x + y) / (2 * N)) * 24));
      const rx = (pX0 + x * pPitch).toFixed(1);
      const ry = (pY0 + y * pPitch).toFixed(1);
      const cls = cell.bg ? 'pbg' : `pb d${bucket}`;
      portraitRects.push(`<rect x="${rx}" y="${ry}" width="${pSize}" height="${pSize}" rx="1.6" fill="${fill}" class="${cls}"/>`);
    }
  }

  // Build 5x7 pixel font matrix for shortName
  const letterCols = [];
  for (let i = 0; i < shortName.length; i++) {
    const ch = shortName[i];
    const glyph = PIXEL_FONT[ch] || PIXEL_FONT[' '];
    const gw = glyph[0].length;
    for (let c = 0; c < gw; c++) {
      const colBits = [];
      for (let r = 0; r < 7; r++) colBits.push(glyph[r][c] === '1');
      letterCols.push(colBits);
    }
    if (i < shortName.length - 1) {
      letterCols.push([false, false, false, false, false, false, false]);
    }
  }

  const padX = 2;
  const totalCols = letterCols.length + padX * 2; // 47 + 4 = 51 for TASNIMUL
  const totalRows = 9;
  const gX0 = 424;
  const gY0 = 50;
  const gPitch = Math.min(16.2, (1244 - gX0) / totalCols);
  const gSize = +(gPitch - 2.6).toFixed(1);

  const rand = mulberry32(90210);
  const nameRects = [];
  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < totalCols; c++) {
      const lx = c - padX;
      const ly = r - 1;
      const isLetter =
        lx >= 0 && lx < letterCols.length && ly >= 0 && ly < 7 && letterCols[lx][ly];
      const rx = (gX0 + c * gPitch).toFixed(1);
      const ry = (gY0 + r * gPitch).toFixed(1);

      // Clean empty grid cell underneath every position
      nameRects.push(`<rect x="${rx}" y="${ry}" width="${gSize}" height="${gSize}" rx="2.5" fill="${t.squares[0]}"/>`);

      // Subtle random contribution graph overlay that appears during intro/reset then clears so TASNIMUL pops cleanly!
      const bgPick = rand();
      const baseLevel = bgPick < 0.56 ? 0 : bgPick < 0.80 ? 1 : bgPick < 0.94 ? 2 : 3;
      if (!isLetter && baseLevel > 0) {
        const rndBucket = Math.min(23, Math.floor((c / totalCols) * 24));
        nameRects.push(
          `<rect x="${rx}" y="${ry}" width="${gSize}" height="${gSize}" rx="2.5" fill="${t.squares[baseLevel]}" class="nb n${rndBucket}"/>`
        );
      }

      if (isLetter) {
        const colBucket = Math.min(23, Math.floor((c / totalCols) * 24));
        const letterFill = mode === 'dark' ? '#38BDF8' : '#2563EB';
        nameRects.push(
          `<rect x="${rx}" y="${ry}" width="${gSize}" height="${gSize}" rx="2.5" fill="${letterFill}" class="nl n${colBucket}"/>`
        );
      }
    }
  }

  // Delay classes for smooth ripple (12s loop, finished & crystal-clear for ~72% of cycle)
  const delayRules = [];
  for (let i = 0; i < 24; i++) {
    const pDelay = (i * 0.045).toFixed(2);
    const nDelay = (0.18 + i * 0.045).toFixed(2);
    delayRules.push(`.d${i} { animation-delay: ${pDelay}s; }`);
    delayRules.push(`.n${i} { animation-delay: ${nDelay}s; }`);
  }

  const extraCss = `
    @keyframes popSq {
      0%, 2% { opacity: 0.08; }
      7%, 85% { opacity: 1; }
      93%, 100% { opacity: 0.08; }
    }
    @keyframes bgFadeOut {
      0%, 8% { opacity: 0.78; }
      14%, 85% { opacity: 0; }
      91%, 100% { opacity: 0.78; }
    }
    @keyframes nameLit {
      0%, 7% { opacity: 0; }
      12%, 86% { opacity: 1; }
      92%, 100% { opacity: 0; }
    }
    @keyframes sweepGlow {
      0%, 30% { transform: translateX(-180px); opacity: 0; }
      34% { opacity: 0.65; }
      48% { transform: translateX(${Math.round(totalCols * gPitch + 180)}px); opacity: 0.65; }
      52%, 100% { transform: translateX(${Math.round(totalCols * gPitch + 180)}px); opacity: 0; }
    }
    @keyframes fadeRole {
      0%, 6% { opacity: 0; }
      14%, 87% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
    .pb { animation: popSq 12s ease-in-out infinite; }
    .nb { animation: bgFadeOut 12s ease-in-out infinite; opacity: 0; }
    .nl { animation: nameLit 12s ease-in-out infinite; }
    .sweep { animation: sweepGlow 12s ease-in-out infinite; }
    .role-fade { animation: fadeRole 12s ease-in-out infinite; }
    ${delayRules.join('\n    ')}
  `;

  const gridH = totalRows * gPitch;
  const body = `
    <defs>
      <clipPath id="nameClip">
        <rect x="${gX0}" y="${gY0}" width="${(totalCols * gPitch).toFixed(1)}" height="${gridH.toFixed(1)}" rx="6"/>
      </clipPath>
      <linearGradient id="sweepGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
        <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.75"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
      </linearGradient>
    </defs>

    <!-- Left 40x40 Square Portrait Frame -->
    <rect x="30" y="30" width="360" height="360" rx="12" fill="${t.tile}" stroke="${t.tileBorder}" stroke-width="1"/>
    <g>${portraitRects.join('')}</g>

    <!-- Right Name Contribution Grid -->
    <g>${nameRects.join('')}</g>
    <g clip-path="url(#nameClip)">
      <rect x="${gX0}" y="${gY0 - 10}" width="110" height="${(gridH + 20).toFixed(1)}" fill="url(#sweepGrad)" class="sweep"/>
    </g>

    <!-- Role, Tagline & Location -->
    <g class="role-fade">
      <text x="${gX0}" y="260" font-size="21.5" font-weight="700" class="txt">${esc(config.role)}</text>
      <text x="${gX0}" y="294" font-size="13.5" class="mut">${esc(subTagline)}</text>
      <line x1="${gX0}" y1="322" x2="1244" y2="322" stroke="${t.border}" stroke-width="1"/>
      <rect x="${gX0}" y="343" width="10" height="10" rx="2.5" fill="${t.accent}"/>
      <text x="${gX0 + 18}" y="353" font-size="14.5" class="mut">${esc(config.location)}</text>
      <text x="1244" y="353" text-anchor="end" font-size="14" font-weight="700" class="acc">${esc(handle)}</text>
    </g>
  `;

  return baseCardShell(W, H, t, `${config.fullName} — Header`, `${config.fullName} GitHub Profile Header`, fontCss, extraCss, body);
}

// ============================================================================
// 2. ABOUT CARD — git log --graph (1280 x 314)
// ============================================================================
async function renderAboutCard(mode, t) {
  const W = 1280;
  const H = 314;
  const items = config.about;
  const headTag = '(HEAD -> main)';
  const hashes = items.map((it) => shortHash(it.message));
  const usedText = `about git log --graph ${headTag} ${hashes.join(' ')} ${items.map((i) => i.message + i.date).join('')}`;
  const fontCss = await embedFonts(usedText);

  const startY = 86;
  const rowGap = 38;
  const branchX = 48;
  const lineLen = (items.length - 1) * rowGap;

  const rowsSvg = items
    .map((item, idx) => {
      const y = startY + idx * rowGap;
      const hash = hashes[idx];
      const isHead = idx === 0;
      const msgX = isHead ? 268 : 148;
      const nodeSvg = isHead
        ? `<circle cx="${branchX}" cy="${y - 4}" r="6.5" fill="${t.card}" stroke="${t.accent}" stroke-width="2.5"/>
           <circle cx="${branchX}" cy="${y - 4}" r="2.6" fill="${t.accent}"/>`
        : `<circle cx="${branchX}" cy="${y - 4}" r="4.2" fill="${t.accent}"/>`;

      const headSvg = isHead
        ? `<text x="148" y="${y}" font-size="13" font-weight="700" class="acc">${esc(headTag)}</text>`
        : '';

      return `
        <g class="crow r${idx}">
          ${nodeSvg}
          <text x="72" y="${y}" font-size="13" class="mut">${hash}</text>
          ${headSvg}
          <text x="${msgX}" y="${y}" font-size="14" class="txt">${esc(item.message)}</text>
          <text x="1244" y="${y}" text-anchor="end" font-size="12.5" class="mut">${esc(item.date)}</text>
        </g>
      `;
    })
    .join('');

  const delayCss = items.map((_, i) => `.r${i} { animation-delay: ${(0.25 + i * 0.2).toFixed(2)}s; }`).join('\n    ');
  const extraCss = `
    @keyframes drawLine {
      0%, 2% { stroke-dashoffset: ${lineLen}; }
      18%, 85% { stroke-dashoffset: 0; }
      93%, 100% { stroke-dashoffset: ${lineLen}; }
    }
    @keyframes rowIn {
      0%, 2% { opacity: 0; transform: translateX(-8px); }
      9%, 85% { opacity: 1; transform: translateX(0); }
      93%, 100% { opacity: 0; transform: translateX(-4px); }
    }
    .bline {
      stroke-dasharray: ${lineLen};
      animation: drawLine 12s ease-in-out infinite;
    }
    .crow { animation: rowIn 12s ease-out infinite; }
    ${delayCss}
  `;

  const body = `
    ${cardHeaderStrip('about', 'git log --graph', t)}
    <line x1="${branchX}" y1="${startY - 4}" x2="${branchX}" y2="${startY - 4 + lineLen}" stroke="${t.accent}" stroke-width="2" class="bline" opacity="0.7"/>
    ${rowsSvg}
  `;

  return baseCardShell(W, H, t, 'About — git log', 'About Tasnimul Hasan as git log graph', fontCss, extraCss, body);
}

// ============================================================================
// 3. STACK CARD (1280 x 300) — 2 rows x 8 tiles
// ============================================================================
async function renderStackCard(mode, t) {
  const W = 1280;
  const H = 300;
  const tools = config.stack.slice(0, 16);
  const cmd = `ls ~/stack | wc -l  ${tools.length}`;
  const usedText = `stack ${cmd} ${tools.map((x) => x.name).join('')}`;
  const fontCss = await embedFonts(usedText);

  const cols = 8;
  const tileW = 140;
  const tileH = 96;
  const gapX = 12;
  const gapY = 14;
  const x0 = 36;
  const y0 = 68;

  const tilesSvg = tools
    .map((tool, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = x0 + col * (tileW + gapX);
      const y = y0 + row * (tileH + gapY);
      const cx = x + tileW / 2;
      const cy = y + tileH / 2;
      const iconPath = getLogoPath(tool.slug);
      const color = adaptIconColor(tool.color, mode, t);

      return `
        <g class="stile st${i}" style="transform-origin: ${cx}px ${cy}px;">
          <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${t.tile}" stroke="${t.tileBorder}" stroke-width="1"/>
          <g transform="translate(${x + tileW / 2 - 16}, ${y + 18}) scale(1.333)">
            <path d="${iconPath}" fill="${color}"/>
          </g>
          <text x="${cx}" y="${y + 78}" text-anchor="middle" font-size="12.5" font-weight="700" class="txt">${esc(tool.name)}</text>
        </g>
      `;
    })
    .join('');

  const delayCss = tools.map((_, i) => `.st${i} { animation-delay: ${(i * 0.06).toFixed(2)}s; }`).join('\n    ');
  const extraCss = `
    @keyframes flipTile {
      0%, 2% { opacity: 0; transform: scaleX(0.15) scaleY(0.92); }
      9%, 84% { opacity: 1; transform: scaleX(1) scaleY(1); }
      92%, 100% { opacity: 0; transform: scaleX(0.15) scaleY(0.92); }
    }
    .stile { animation: flipTile 12s ease-out infinite; }
    ${delayCss}
  `;

  const body = `
    ${cardHeaderStrip('stack', cmd, t)}
    ${tilesSvg}
  `;

  return baseCardShell(W, H, t, 'Tech Stack', 'Tech stack icons grid', fontCss, extraCss, body);
}

// ============================================================================
// 4. STATS CARD — Half Width (630 x 304)
// ============================================================================
async function renderStatsCard(mode, t, gh) {
  const W = 630;
  const H = 304;
  const metrics = [
    { label: 'Commits', value: gh.stats.commits },
    { label: 'PRs', value: gh.stats.prs },
    { label: 'Issues', value: gh.stats.issues },
    { label: 'Stars', value: gh.stats.stars },
    { label: 'Repos', value: gh.stats.repos },
  ];
  const usedText = `stats github overview Sample data ${metrics.map((m) => `${m.label}${m.value}`).join('')}`;
  const fontCss = await embedFonts(usedText);

  const maxBlocks = 9;
  const blockW = 70;
  const blockH = 14;
  const blockGap = 4;
  const baseY = 250;
  const colSpacing = 112;
  const startX = 56;

  const towersSvg = [];
  const delayRules = [];
  let animIdx = 0;

  metrics.forEach((m, colIdx) => {
    const x = startX + colIdx * colSpacing;
    const cx = x + blockW / 2;
    // Log scale so small non-zero numbers show cleanly; 0 shows 0 lit blocks (honest!)
    const count =
      m.value <= 0 ? 0 : Math.max(1, Math.min(maxBlocks, Math.round(Math.log10(m.value + 1) * 3.4)));

    // Faint ghost track behind tower
    for (let b = 0; b < maxBlocks; b++) {
      const y = baseY - (b + 1) * blockH - b * blockGap;
      towersSvg.push(`<rect x="${x}" y="${y}" width="${blockW}" height="${blockH}" rx="3.5" fill="${t.squares[0]}" opacity="0.55"/>`);
    }

    // Active stacked blocks
    for (let b = 0; b < count; b++) {
      const y = baseY - (b + 1) * blockH - b * blockGap;
      const shadeIdx = Math.min(4, 1 + Math.floor((b / Math.max(1, count - 1)) * 3));
      const fill = t.squares[shadeIdx];
      const d = (colIdx * 0.18 + b * 0.09).toFixed(2);
      const cls = `sb${animIdx}`;
      delayRules.push(`.${cls} { animation-delay: ${d}s; }`);
      towersSvg.push(`<rect x="${x}" y="${y}" width="${blockW}" height="${blockH}" rx="3.5" fill="${fill}" class="sblk ${cls}"/>`);
      animIdx++;
    }

    const numY = count === 0 ? baseY - 12 : baseY - count * (blockH + blockGap) - 8;
    const numDelay = (colIdx * 0.18 + count * 0.09 + 0.1).toFixed(2);
    const nCls = `sn${colIdx}`;
    delayRules.push(`.${nCls} { animation-delay: ${numDelay}s; }`);
    towersSvg.push(
      `<text x="${cx}" y="${numY}" text-anchor="middle" font-size="16" font-weight="700" class="txt snum ${nCls}">${m.value}</text>`
    );
    towersSvg.push(
      `<text x="${cx}" y="274" text-anchor="middle" font-size="12" class="mut">${esc(m.label)}</text>`
    );
  });

  const extraCss = `
    @keyframes dropBlk {
      0%, 2% { opacity: 0; transform: translateY(-22px); }
      9%, 85% { opacity: 1; transform: translateY(0); }
      93%, 100% { opacity: 0; transform: translateY(-10px); }
    }
    @keyframes fadeNum {
      0%, 2% { opacity: 0; }
      9%, 85% { opacity: 1; }
      93%, 100% { opacity: 0; }
    }
    .sblk { animation: dropBlk 12s ease-out infinite; }
    .snum { animation: fadeNum 12s ease-out infinite; }
    ${delayRules.join('\n    ')}
  `;

  const body = `
    ${cardHeaderStrip('stats', 'github overview', t)}
    ${towersSvg.join('')}
  `;

  return baseCardShell(
    W,
    H,
    t,
    'GitHub Stats',
    'GitHub stats stacked blocks',
    fontCss,
    extraCss,
    body,
    sampleBadgeSvg(W, t, gh.isSample)
  );
}

// ============================================================================
// 5. LANGUAGES CARD — Half Width (630 x 304) — 10x10 = 100 squares (1% each)
// ============================================================================
async function renderLanguagesCard(mode, t, gh) {
  const W = 630;
  const H = 304;
  const rawLangs = (gh.languages || []).slice(0, 6);
  const totalSize = rawLangs.reduce((s, l) => s + l.size, 0) || 1;

  // Largest-remainder allocation so percentages sum to EXACTLY 100 squares
  const exact = rawLangs.map((l) => ({
    name: l.name,
    color: l.color || t.accent,
    raw: (l.size / totalSize) * 100,
  }));
  const floored = exact.map((e) => ({ ...e, pct: Math.floor(e.raw), rem: e.raw - Math.floor(e.raw) }));
  let remCount = 100 - floored.reduce((s, x) => s + x.pct, 0);
  const byRem = [...floored].sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < remCount && i < byRem.length; i++) byRem[i].pct += 1;
  const langs = floored.filter((l) => l.pct > 0);

  const usedText = `languages top 100% Sample data ${langs.map((l) => `${l.name}${l.pct}%`).join('')}`;
  const fontCss = await embedFonts(usedText);

  const flatColors = [];
  for (const l of langs) {
    for (let k = 0; k < l.pct; k++) flatColors.push(l.color);
  }
  while (flatColors.length < 100) flatColors.push(t.squares[0]);

  const gX0 = 36;
  const gY0 = 68;
  const pitch = 20.4;
  const sqSize = 16.5;

  const sqSvg = [];
  const delayRules = [];
  for (let i = 0; i < 25; i++) {
    delayRules.push(`.ld${i} { animation-delay: ${(i * 0.08).toFixed(2)}s; }`);
  }

  for (let i = 0; i < 100; i++) {
    const col = i % 10;
    const row = Math.floor(i / 10);
    const x = (gX0 + col * pitch).toFixed(1);
    const y = (gY0 + row * pitch).toFixed(1);
    const bucket = Math.min(24, Math.floor(i / 4));
    sqSvg.push(`<rect x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3.2" fill="${t.squares[0]}" opacity="0.5"/>`);
    sqSvg.push(`<rect x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3.2" fill="${flatColors[i]}" class="lsq ld${bucket}"/>`);
  }

  const legendSvg = langs
    .map((l, idx) => {
      const y = 84 + idx * 33;
      return `
        <g class="lleg ld${Math.min(24, idx * 3 + 2)}">
          <rect x="278" y="${y - 11}" width="13" height="13" rx="3" fill="${l.color}"/>
          <text x="302" y="${y}" font-size="13.5" font-weight="700" class="txt">${esc(l.name)}</text>
          <text x="594" y="${y}" text-anchor="end" font-size="13" class="mut">${l.pct}%</text>
          <line x1="278" y1="${y + 11}" x2="594" y2="${y + 11}" stroke="${t.border}" stroke-width="1" opacity="0.6"/>
        </g>
      `;
    })
    .join('');

  const extraCss = `
    @keyframes fillSq {
      0%, 2% { opacity: 0; }
      8%, 85% { opacity: 1; }
      93%, 100% { opacity: 0; }
    }
    .lsq, .lleg { animation: fillSq 12s ease-in-out infinite; }
    ${delayRules.join('\n    ')}
  `;

  const body = `
    ${cardHeaderStrip('languages', 'top 100%', t)}
    ${sqSvg.join('')}
    ${legendSvg}
  `;

  return baseCardShell(
    W,
    H,
    t,
    'Languages',
    'Top programming languages 100-square breakdown',
    fontCss,
    extraCss,
    body,
    sampleBadgeSvg(W, t, gh.isSample)
  );
}

// ============================================================================
// 6. STREAK CARD — Full Width (1280 x 268)
// ============================================================================
async function renderStreakCard(mode, t, gh) {
  const W = 1280;
  const H = 268;
  const st = gh.streak;
  const totalStr = String(st.totalContributions);
  const curStr = `${st.current.count}d`;
  const longStr = `${st.longest.count}d`;
  const curRange =
    st.current.count > 0
      ? `${formatDateShort(st.current.start)} – ${formatDateShort(st.current.end)}`
      : 'Start today';
  const longRange =
    st.longest.count > 0
      ? `${formatDateShort(st.longest.start)} – ${formatDateShort(st.longest.end)}`
      : '—';

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const usedText = `streak 52 weeks Sample data Total Current Longest ${totalStr} ${curStr} ${longStr} ${curRange} ${longRange} past year ${months.join('')} Less More`;
  const fontCss = await embedFonts(usedText);

  const weeks = (st.weeks || []).slice(-52);
  const gX0 = 36;
  const gY0 = 86;
  const pitch = 16.2;
  const sqSize = 12.8;

  const levelIdx = (lvl) => {
    switch (lvl) {
      case 'FIRST_QUARTILE': return 1;
      case 'SECOND_QUARTILE': return 2;
      case 'THIRD_QUARTILE': return 3;
      case 'FOURTH_QUARTILE': return 4;
      default: return 0;
    }
  };

  // Track month header labels
  const monthLabels = [];
  let prevMonth = -1;
  const sqSvg = [];
  const streakOverlay = [];
  let streakStep = 0;

  weeks.forEach((week, wIdx) => {
    const days = week.contributionDays || [];
    if (days[0]?.date) {
      const m = new Date(`${days[0].date}T00:00:00Z`).getUTCMonth();
      if (m !== prevMonth && wIdx < 50) {
        monthLabels.push(
          `<text x="${(gX0 + wIdx * pitch).toFixed(1)}" y="${gY0 - 9}" font-size="10.5" class="mut">${months[m]}</text>`
        );
        prevMonth = m;
      }
    }
    days.forEach((day, dIdx) => {
      const x = (gX0 + wIdx * pitch).toFixed(1);
      const y = (gY0 + dIdx * pitch).toFixed(1);
      const lvl = levelIdx(day.contributionLevel);
      const bkt = Math.min(25, Math.floor(wIdx / 2));
      sqSvg.push(`<rect x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="2.5" fill="${t.squares[lvl]}" class="cg c${bkt}"/>`);

      // Highlight longest streak day-by-day!
      if (st.longest.start && st.longest.end && day.date >= st.longest.start && day.date <= st.longest.end) {
        const sCls = `sk${Math.min(39, streakStep)}`;
        streakOverlay.push(
          `<rect x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="2.5" fill="${mode === 'dark' ? '#7DD3FC' : '#1D4ED8'}" stroke="${mode === 'dark' ? '#E0F2FE' : '#1E3A8A'}" stroke-width="0.9" class="sk ${sCls}"/>`
        );
        streakStep++;
      }
    });
  });

  const delayCss = [];
  for (let i = 0; i < 26; i++) delayCss.push(`.c${i} { animation-delay: ${(i * 0.045).toFixed(2)}s; }`);
  for (let i = 0; i < 40; i++) delayCss.push(`.sk${i} { animation-delay: ${(1.4 + i * 0.075).toFixed(2)}s; }`);

  const extraCss = `
    @keyframes calPop {
      0%, 2% { opacity: 0.1; }
      7%, 85% { opacity: 1; }
      93%, 100% { opacity: 0.1; }
    }
    @keyframes streakLit {
      0%, 10% { opacity: 0; }
      15%, 85% { opacity: 1; }
      92%, 100% { opacity: 0; }
    }
    .cg { animation: calPop 12s ease-in-out infinite; }
    .sk { animation: streakLit 12s ease-in-out infinite; }
    ${delayCss.join('\n    ')}
  `;

  // Compact legend below heatmap
  const legY = gY0 + 7 * pitch + 18;
  const legendSquares = t.squares
    .map((c, i) => `<rect x="${770 + i * 16}" y="${legY - 10}" width="11" height="11" rx="2" fill="${c}"/>`)
    .join('');

  // Right metrics column (x=910..1244)
  const statBox = (y, label, val, sub, highlight = false) => `
    <rect x="914" y="${y}" width="330" height="58" rx="10" fill="${t.tile}" stroke="${highlight ? t.accent : t.tileBorder}" stroke-width="${highlight ? 1.4 : 1}"/>
    <text x="932" y="${y + 24}" font-size="11.5" class="mut">${esc(label)}</text>
    <text x="932" y="${y + 44}" font-size="11" class="mut" opacity="0.85">${esc(sub)}</text>
    <text x="1226" y="${y + 38}" text-anchor="end" font-size="24" font-weight="700" class="${highlight ? 'acc' : 'txt'}">${esc(val)}</text>
  `;

  const body = `
    ${cardHeaderStrip('streak', '52 weeks', t)}
    ${monthLabels.join('')}
    ${sqSvg.join('')}
    ${streakOverlay.join('')}
    <text x="734" y="${legY}" font-size="10.5" class="mut">Less</text>
    ${legendSquares}
    <text x="854" y="${legY}" font-size="10.5" class="mut">More</text>
    ${statBox(60, 'Total contributions', totalStr, 'past year', false)}
    ${statBox(128, 'Current streak', curStr, curRange, false)}
    ${statBox(196, 'Longest streak', longStr, longRange, true)}
  `;

  return baseCardShell(
    W,
    H,
    t,
    'Contribution Streak',
    'Yearly contribution graph and streak stats',
    fontCss,
    extraCss,
    body,
    sampleBadgeSvg(W, t, gh.isSample)
  );
}

// ============================================================================
// 7. PROJECTS HEADING (1280 x 62) & PROJECT CARDS (630 x 196 each)
// ============================================================================
async function renderProjectsHeading(mode, t) {
  const W = 1280;
  const H = 62;
  const cmd = `pinned // ${config.projects.length} repositories`;
  const usedText = `projects ${cmd}`;
  const fontCss = await embedFonts(usedText);

  const squares = [0, 1, 2, 3, 4]
    .map(
      (i) =>
        `<rect x="${1164 + i * 16}" y="26" width="11" height="11" rx="2.5" fill="${t.squares[i]}" class="ps ps${i}"/>`
    )
    .join('');

  const extraCss = `
    @keyframes pulseSq {
      0%, 10% { opacity: 0.25; }
      20%, 84% { opacity: 1; }
      94%, 100% { opacity: 0.25; }
    }
    .ps { animation: pulseSq 12s ease-in-out infinite; }
    .ps0 { animation-delay: 0s; } .ps1 { animation-delay: 0.12s; } .ps2 { animation-delay: 0.24s; }
    .ps3 { animation-delay: 0.36s; } .ps4 { animation-delay: 0.48s; }
  `;

  const body = `
    ${cardHeaderStrip('projects', cmd, t, 36)}
    ${squares}
  `;
  return baseCardShell(W, H, t, 'Projects', 'Featured Projects Heading', fontCss, extraCss, body);
}

async function renderProjectCard(mode, t, proj, idx) {
  const W = 630;
  const H = 196;
  const descLines = wrapText(proj.description, 56, 2);
  const usedText = `${proj.name} ${proj.repo} ${descLines.join('')} ${proj.language} ${proj.tags.join('')} ↗`;
  const fontCss = await embedFonts(usedText);

  // Subtle decorative 4-square corner cluster
  const dec = [
    [562, 24, 1], [578, 24, 3], [594, 24, 2],
    [578, 40, 2], [594, 40, 4],
  ]
    .map(
      ([x, y, lvl], i) =>
        `<rect x="${x}" y="${y}" width="11" height="11" rx="2.5" fill="${t.squares[lvl]}" class="pd pd${i}"/>`
    )
    .join('');

  // Render tags right-aligned along bottom
  let tagX = 594;
  const tagSvgs = [];
  for (let i = proj.tags.length - 1; i >= 0; i--) {
    const tag = proj.tags[i];
    const tw = Math.max(54, tag.length * 7.8 + 18);
    tagX -= tw;
    tagSvgs.push(`
      <rect x="${tagX}" y="144" width="${tw}" height="24" rx="6" fill="${t.tile}" stroke="${t.tileBorder}" stroke-width="1"/>
      <text x="${tagX + tw / 2}" y="159.5" text-anchor="middle" font-size="11" class="mut">${esc(tag)}</text>
    `);
    tagX -= 8;
  }

  const delayBase = (idx * 0.18).toFixed(2);
  const extraCss = `
    @keyframes cardIn {
      0%, 2% { opacity: 0; transform: translateY(8px); }
      10%, 85% { opacity: 1; transform: translateY(0); }
      93%, 100% { opacity: 0; transform: translateY(4px); }
    }
    .pin { animation: cardIn 12s ease-out ${delayBase}s infinite; }
    .pd { animation: cardIn 12s ease-out infinite; }
    .pd0 { animation-delay: 0.2s; } .pd1 { animation-delay: 0.32s; } .pd2 { animation-delay: 0.44s; }
    .pd3 { animation-delay: 0.56s; } .pd4 { animation-delay: 0.68s; }
  `;

  const body = `
    <g class="pin">
      <g transform="translate(32, 26) scale(0.9)">
        <path d="${CUSTOM_ICONS.repo}" fill="${t.accent}"/>
      </g>
      <text x="62" y="42" font-size="18.5" font-weight="700" class="txt">${esc(proj.name)}</text>
      <text x="62" y="61" font-size="11.5" class="mut">${esc(proj.repo)} ↗</text>
      ${dec}
      <text x="32" y="96" font-size="13" class="txt" opacity="0.92">${esc(descLines[0] || '')}</text>
      ${descLines[1] ? `<text x="32" y="116" font-size="13" class="txt" opacity="0.92">${esc(descLines[1])}</text>` : ''}
      <line x1="32" y1="132" x2="594" y2="132" stroke="${t.border}" stroke-width="1" opacity="0.7"/>
      <circle cx="39" cy="156" r="5.5" fill="${proj.languageColor || t.accent}"/>
      <text x="53" y="160.5" font-size="12.5" font-weight="700" class="txt">${esc(proj.language)}</text>
      ${tagSvgs.join('')}
    </g>
  `;

  return baseCardShell(W, H, t, proj.name, `Project ${proj.name}: ${proj.description}`, fontCss, extraCss, body);
}

// ============================================================================
// 8. LINK BUTTON CARDS (305 x 84 each)
// ============================================================================
async function renderLinkCard(mode, t, link, idx) {
  const W = 305;
  const H = 84;
  const usedText = `${link.label} ${link.handle} ↗`;
  const fontCss = await embedFonts(usedText);
  const iconPath = getLogoPath(link.slug);
  const iconColor = adaptIconColor(link.color, mode, t);
  const delay = (idx * 0.16).toFixed(2);

  const extraCss = `
    @keyframes btnIn {
      0%, 2% { opacity: 0; transform: translateY(6px); }
      10%, 86% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(3px); }
    }
    .lbtn { animation: btnIn 12s ease-out ${delay}s infinite; }
  `;

  const body = `
    <g class="lbtn">
      <rect x="16" y="18" width="48" height="48" rx="11" fill="${t.tile}" stroke="${t.tileBorder}" stroke-width="1"/>
      <g transform="translate(28, 30) scale(1.0)">
        <path d="${iconPath}" fill="${iconColor}"/>
      </g>
      <text x="78" y="38" font-size="15" font-weight="700" class="txt">${esc(link.label)}</text>
      <text x="78" y="57" font-size="10.8" class="mut">${esc(link.handle)}</text>
      <text x="285" y="47" text-anchor="end" font-size="15" font-weight="700" class="acc">↗</text>
    </g>
  `;

  return baseCardShell(W, H, t, link.label, `${link.label} link: ${link.handle}`, fontCss, extraCss, body);
}

// ============================================================================
// 9. FOOTER CARD — git push origin main (1280 x 92)
// ============================================================================
async function renderFooterCard(mode, t) {
  const W = 1280;
  const H = 92;
  const cmd = '$ git push origin main';
  const doneMsg = 'Everything up-to-date';
  const usedText = `${cmd} ${doneMsg}`;
  const fontCss = await embedFonts(usedText);

  const totalSq = 34;
  const startX = 336;
  const pitch = 17.5;
  const sqSize = 13;

  const barBg = [];
  const barFg = [];
  const delayCss = [];
  for (let i = 0; i < totalSq; i++) {
    const x = (startX + i * pitch).toFixed(1);
    const shadeIdx = Math.min(4, 1 + Math.floor((i / totalSq) * 4));
    barBg.push(`<rect x="${x}" y="39.5" width="${sqSize}" height="${sqSize}" rx="2.6" fill="${t.squares[0]}"/>`);
    barFg.push(`<rect x="${x}" y="39.5" width="${sqSize}" height="${sqSize}" rx="2.6" fill="${t.squares[shadeIdx]}" class="fbar fb${i}"/>`);
    delayCss.push(`.fb${i} { animation-delay: ${(0.4 + i * 0.065).toFixed(2)}s; }`);
  }

  const extraCss = `
    @keyframes fillBar {
      0%, 2% { opacity: 0; }
      6%, 86% { opacity: 1; }
      93%, 100% { opacity: 0; }
    }
    @keyframes donePop {
      0%, 22% { opacity: 0; }
      28%, 86% { opacity: 1; }
      93%, 100% { opacity: 0; }
    }
    .fbar { animation: fillBar 12s ease-out infinite; }
    .fdone { animation: donePop 12s ease-out infinite; }
    ${delayCss.join('\n    ')}
  `;

  const body = `
    <rect x="36" y="41" width="9" height="9" rx="2" fill="${t.accent}"/>
    <text x="56" y="51" font-size="14.5" font-weight="700" class="txt">${esc(cmd)}</text>
    ${barBg.join('')}
    ${barFg.join('')}
    <text x="1244" y="51" text-anchor="end" font-size="14" font-weight="700" class="acc fdone">${esc(doneMsg)}</text>
  `;

  return baseCardShell(W, H, t, 'Footer', 'git push origin main progress bar', fontCss, extraCss, body);
}

// ============================================================================
// BUILD README.md & LOCAL PREVIEW
// ============================================================================
function pictureTag(name, alt, width) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="./profile/cards/${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="./profile/cards/${name}-light.svg"><img alt="${esc(alt)}" src="./profile/cards/${name}-dark.svg" width="${width}"></picture>`;
}

function buildReadme() {
  const p = config.projects;
  const l = config.links;
  return `<div align="center">

<p>
  ${pictureTag('header', `${config.fullName} — ${config.role}`, '100%')}
</p>

<p>
  ${pictureTag('about', 'About — git log graph', '100%')}
</p>

<p>
  ${pictureTag('stack', 'Tech Stack', '100%')}
</p>

<p>
  ${pictureTag('stats', 'GitHub Stats', '49%')}
  ${pictureTag('languages', 'Top Languages', '49%')}
</p>

<p>
  ${pictureTag('streak', 'Contribution Streak', '100%')}
</p>

<p>
  ${pictureTag('projects-heading', 'Featured Projects', '100%')}
</p>

<p>
  <a href="${p[0].url}">${pictureTag('project-1', `${p[0].name} — ${p[0].description}`, '49%')}</a>
  <a href="${p[1].url}">${pictureTag('project-2', `${p[1].name} — ${p[1].description}`, '49%')}</a>
</p>

<p>
  <a href="${p[2].url}">${pictureTag('project-3', `${p[2].name} — ${p[2].description}`, '49%')}</a>
  <a href="${p[3].url}">${pictureTag('project-4', `${p[3].name} — ${p[3].description}`, '49%')}</a>
</p>

<p>
  <a href="${l[0].url}">${pictureTag('link-1', `${l[0].label} — ${l[0].handle}`, '23%')}</a>
  <a href="${l[1].url}">${pictureTag('link-2', `${l[1].label} — ${l[1].handle}`, '23%')}</a>
  <a href="${l[2].url}">${pictureTag('link-3', `${l[2].label} — ${l[2].handle}`, '23%')}</a>
  <a href="${l[3].url}">${pictureTag('link-4', `${l[3].label} — ${l[3].handle}`, '23%')}</a>
</p>

<p>
  ${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}
</p>

</div>
`;
}

function buildPreviewHtml() {
  const stackHtml = (mode) => `
    <div class="gh-box ${mode}">
      <div class="gh-bar">${config.username} / README.md (${mode.toUpperCase()} MODE)</div>
      <div class="stack">
        <img src="./cards/header-${mode}.svg" class="w100" alt="Header"/>
        <img src="./cards/about-${mode}.svg" class="w100" alt="About"/>
        <img src="./cards/stack-${mode}.svg" class="w100" alt="Stack"/>
        <div class="row2">
          <img src="./cards/stats-${mode}.svg" alt="Stats"/>
          <img src="./cards/languages-${mode}.svg" alt="Languages"/>
        </div>
        <img src="./cards/streak-${mode}.svg" class="w100" alt="Streak"/>
        <img src="./cards/projects-heading-${mode}.svg" class="w100" alt="Projects"/>
        <div class="row2">
          <a href="${config.projects[0].url}" target="_blank"><img src="./cards/project-1-${mode}.svg" alt="Project 1"/></a>
          <a href="${config.projects[1].url}" target="_blank"><img src="./cards/project-2-${mode}.svg" alt="Project 2"/></a>
        </div>
        <div class="row2">
          <a href="${config.projects[2].url}" target="_blank"><img src="./cards/project-3-${mode}.svg" alt="Project 3"/></a>
          <a href="${config.projects[3].url}" target="_blank"><img src="./cards/project-4-${mode}.svg" alt="Project 4"/></a>
        </div>
        <div class="row4">
          ${config.links.map((lk, i) => `<a href="${lk.url}" target="_blank"><img src="./cards/link-${i + 1}-${mode}.svg" alt="${lk.label}"/></a>`).join('')}
        </div>
        <img src="./cards/footer-${mode}.svg" class="w100" alt="Footer"/>
      </div>
    </div>
  `;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${config.fullName} — GitHub README Preview</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 28px 18px 60px; font-family: system-ui, -apple-system, sans-serif; background: #0d1117; color: #e6edf3; transition: background 0.2s; }
  body.light-page { background: #f6f8fa; color: #1f2328; }
  .toolbar { max-width: 900px; margin: 0 auto 20px; display: flex; gap: 10px; align-items: center; justify-content: space-between; }
  .toolbar h1 { font-size: 16px; margin: 0; font-weight: 600; }
  .btns { display: flex; gap: 8px; }
  button { padding: 8px 14px; border-radius: 8px; border: 1px solid #30363d; background: #161b22; color: #e6edf3; cursor: pointer; font-weight: 600; font-size: 13px; }
  button.active { background: #2563eb; border-color: #3b82f6; color: #fff; }
  .gh-box { max-width: 896px; margin: 0 auto 28px; border-radius: 12px; padding: 20px; }
  .gh-box.dark { background: #0d1117; border: 1px solid #30363d; }
  .gh-box.light { background: #ffffff; border: 1px solid #d0d7de; }
  .gh-bar { font-size: 12px; font-family: monospace; margin-bottom: 14px; opacity: 0.7; }
  .gh-box.light .gh-bar { color: #1f2328; }
  .stack { display: flex; flex-direction: column; gap: 10px; }
  .w100 { width: 100%; display: block; }
  .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .row2 img, .row2 a, .row4 img, .row4 a { width: 100%; display: block; }
  .row4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .hidden { display: none; }
</style>
</head>
<body>
  <div class="toolbar">
    <h1>@${config.username} — Animated SVG GitHub README Preview (896px GitHub Width)</h1>
    <div class="btns">
      <button id="btnDark" class="active" onclick="setMode('dark')">Dark Mode</button>
      <button id="btnLight" onclick="setMode('light')">Light Mode</button>
      <button id="btnBoth" onclick="setMode('both')">Both</button>
    </div>
  </div>
  <div id="wrapDark">${stackHtml('dark')}</div>
  <div id="wrapLight" class="hidden">${stackHtml('light')}</div>
  <script>
    function setMode(m) {
      document.getElementById('wrapDark').classList.toggle('hidden', m === 'light');
      document.getElementById('wrapLight').classList.toggle('hidden', m === 'dark');
      document.body.classList.toggle('light-page', m === 'light');
      document.getElementById('btnDark').classList.toggle('active', m === 'dark');
      document.getElementById('btnLight').classList.toggle('active', m === 'light');
      document.getElementById('btnBoth').classList.toggle('active', m === 'both');
    }
  </script>
</body>
</html>
`;
}

// ============================================================================
// MAIN EXECUTION
// ============================================================================
async function main() {
  await fs.mkdir(cardsDir, { recursive: true });
  const [gh, portraitGrid] = await Promise.all([loadGitHubData(), buildPortraitGrid()]);

  const written = [];
  for (const mode of ['light', 'dark']) {
    const t = config.theme[mode];
    const cards = [
      ['header', await renderHeaderCard(mode, t, portraitGrid)],
      ['about', await renderAboutCard(mode, t)],
      ['stack', await renderStackCard(mode, t)],
      ['stats', await renderStatsCard(mode, t, gh)],
      ['languages', await renderLanguagesCard(mode, t, gh)],
      ['streak', await renderStreakCard(mode, t, gh)],
      ['projects-heading', await renderProjectsHeading(mode, t)],
      ...await Promise.all(config.projects.map(async (p, i) => [`project-${i + 1}`, await renderProjectCard(mode, t, p, i)])),
      ...await Promise.all(config.links.map(async (lk, i) => [`link-${i + 1}`, await renderLinkCard(mode, t, lk, i)])),
      ['footer', await renderFooterCard(mode, t)],
    ];

    for (const [name, svg] of cards) {
      const filePath = path.join(cardsDir, `${name}-${mode}.svg`);
      await fs.writeFile(filePath, svg, 'utf8');
      written.push(`${name}-${mode}.svg`);
    }
  }

  await fs.writeFile(path.join(rootDir, 'README.md'), buildReadme(), 'utf8');
  await fs.writeFile(path.join(__dirname, 'preview.html'), buildPreviewHtml(), 'utf8');

  console.log(`Rendered ${written.length} animated SVG cards (${gh.isSample ? 'sample data' : 'live GitHub data'}) -> profile/cards/`);
  console.log('Updated README.md and profile/preview.html');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
