// A side's own look, chosen on its page: a logo (one of the badges below, or a picture of its own) and the two colours
// its theme is built from, its main colour and the one its emblem is drawn in. A picture's colours are picked from the
// picture. Kept per phone, by the side's name; a side without one keeps the look it had.

export type TeamLook = {
  logo: { preset: string } | { image: string };
  /** Main colour, then the emblem's. */
  colors: [string, string];
};

export type TeamLooks = Record<string, TeamLook>;

export const lookKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

let looks: TeamLooks = {};
/** The looks every theme and crest reads from; set by the store as they load and change. */
export function setTeamLooks(next: TeamLooks) {
  looks = next;
}
export const teamLookOf = (name?: string | null): TeamLook | undefined => (name ? looks[lookKey(name)] : undefined);

// ─── Colour ──────────────────────────────────────────────────────────────────

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};
const hex = (r: number, g: number, b: number) => `#${((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1).toUpperCase()}`;
const toward = (c: string, by: number, to: string) => {
  const [r, g, b] = rgb(c);
  const [R, G, B] = rgb(to);
  return hex(r + (R - r) * by, g + (G - g) * by, b + (B - b) * by);
};
const deep = (c: string, by: number) => toward(c, by, '#000000');

function hsl(r: number, g: number, b: number) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

const BINS = 24;

/**
 * The two colours of a picture, from its pixels (RGBA, as a canvas gives them): its strongest colour, weighted by how
 * much of the picture it fills and how vivid it is, and the strongest one of a clearly different hue for the emblem.
 * Near-white, near-black, grey and see-through pixels don't count. A picture with one colour gets a cream with it; one
 * with none (black and white) a charcoal and a silver.
 */
export function paletteFromPixels(data: ArrayLike<number>): [string, string] {
  const sums = Array.from({ length: BINS }, () => ({ w: 0, r: 0, g: 0, b: 0, l: 0, n: 0 }));
  let light = 0;
  let counted = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3]! < 128) continue;
    const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
    counted++;
    const { h, s, l } = hsl(r, g, b);
    if (l > 0.86 && s < 0.5) light++;
    if (s < 0.28 || l < 0.12 || l > 0.9) continue;
    const bin = sums[Math.floor(h / (360 / BINS)) % BINS]!;
    const w = s * (1 - Math.abs(l - 0.5));
    bin.w += w;
    bin.r += r * w;
    bin.g += g * w;
    bin.b += b * w;
    bin.l += l * w;
    bin.n++;
  }
  const ranked = sums
    .map((x, i) => ({ ...x, i, light: x.w ? x.l / x.w : 0 }))
    .filter((x) => x.n > 0 && x.w > 0)
    .sort((a, b) => b.w - a.w);
  const colour = (x: (typeof ranked)[number]) => hex(x.r / x.w, x.g / x.w, x.b / x.w);
  // The main colour leads floods and buttons, so a pale one (a cream, a pastel) can't: it's the emblem's at most.
  const top = ranked.find((x) => x.light <= 0.72) ?? ranked[0];
  if (!top) return ['#3A3A3A', '#D9D9D9'];
  const first = colour(top);
  const apart = ranked.find((x) => {
    const gap = Math.abs(x.i - top.i) * (360 / BINS);
    return Math.min(gap, 360 - gap) >= 45 && x.w >= top.w * 0.08;
  });
  if (apart) return [first, colour(apart)];
  return [first, counted && light / counted > 0.08 ? '#F5EEDC' : toward(first, 0.7, '#FFFFFF')];
}

// ─── The badges ──────────────────────────────────────────────────────────────

export type LogoPreset = { id: string; label: string; colors: [string, string]; wall: 'tiles' | 'damask'; emblem: string };

/** A shield, the badge every preset sits in. */
const SHIELD = 'M128 10 L232 42 V126 C232 190 188 228 128 250 C68 228 24 190 24 126 V42 Z';

const star = (cx: number, cy: number, R: number, r: number) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r : R;
    return `${(cx + d * Math.cos(a)).toFixed(1)} ${(cy + d * Math.sin(a)).toFixed(1)}`;
  }).join(' L')} Z`;

/** Twelve badges, each in its own two colours: one emblem in a shield, bold enough for a tab bar. */
export const LOGO_PRESETS: LogoPreset[] = [
  { id: 'bolt', label: 'Bolt', colors: ['#1E6FE0', '#FFD23F'], wall: 'tiles', emblem: 'M150 46 L92 142 H130 L106 214 L172 110 H134 L160 46 Z' },
  { id: 'crown', label: 'Crown', colors: ['#6B2FA0', '#F2C14E'], wall: 'damask', emblem: 'M62 170 L54 88 L96 122 L128 66 L160 122 L202 88 L194 170 Z M62 182 H194 V206 H62 Z' },
  { id: 'flame', label: 'Flame', colors: ['#D9381E', '#FFB627'], wall: 'tiles', emblem: 'M128 48 C152 96 190 112 184 160 C180 196 156 216 128 216 C100 216 76 196 72 160 C68 124 100 114 104 82 C118 104 126 110 128 48 Z' },
  { id: 'star', label: 'Star', colors: ['#0E7C66', '#F4E3B1'], wall: 'damask', emblem: star(128, 136, 76, 32) },
  { id: 'bats', label: 'Bats', colors: ['#1B3A6B', '#E8B04A'], wall: 'tiles', emblem: 'M70 74 L84 60 L176 178 L190 192 L176 206 L162 192 L80 96 Z M186 74 L172 60 L80 178 L66 192 L80 206 L94 192 L176 96 Z M128 88 m-18 0 a18 18 0 1 0 36 0 a18 18 0 1 0 -36 0 Z' },
  { id: 'stumps', label: 'Stumps', colors: ['#2E9E4F', '#F5F1E3'], wall: 'tiles', emblem: 'M82 92 H104 V212 H82 Z M117 92 H139 V212 H117 Z M152 92 H174 V212 H152 Z M76 70 H126 V84 H76 Z M130 70 H180 V84 H130 Z' },
  { id: 'ball', label: 'Ball', colors: ['#B3122E', '#F5F1E3'], wall: 'damask', emblem: 'M128 60 a76 76 0 1 1 0 152 a76 76 0 1 1 0 -152 Z M98 76 C116 106 116 166 98 196 L110 202 C130 168 130 104 110 70 Z M158 76 C140 106 140 166 158 196 L146 202 C126 168 126 104 146 70 Z' },
  { id: 'wings', label: 'Wings', colors: ['#0F8FA6', '#E8F7FA'], wall: 'tiles', emblem: 'M128 120 C104 86 64 72 40 80 C56 96 60 112 54 124 C74 120 84 128 84 140 C100 134 114 140 128 168 C142 140 156 134 172 140 C172 128 182 120 202 124 C196 112 200 96 216 80 C192 72 152 86 128 120 Z' },
  { id: 'peaks', label: 'Peaks', colors: ['#2C3E66', '#7FD1B9'], wall: 'damask', emblem: 'M40 200 L100 96 L130 146 L160 92 L216 200 Z M100 96 L114 120 L100 114 L88 122 Z M160 92 L176 120 L162 114 L148 124 Z' },
  { id: 'sun', label: 'Sun', colors: ['#E86A17', '#FFE08A'], wall: 'tiles', emblem: `M128 98 a38 38 0 1 1 0 76 a38 38 0 1 1 0 -76 Z ${Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    const p = (d: number, o: number) => `${(128 + d * Math.cos(a + o)).toFixed(1)} ${(136 + d * Math.sin(a + o)).toFixed(1)}`;
    return `M${p(50, -0.12)} L${p(82, 0)} L${p(50, 0.12)} Z`;
  }).join(' ')}` },
  { id: 'claw', label: 'Claw', colors: ['#E07B00', '#1A1A1A'], wall: 'damask', emblem: 'M80 72 C96 110 104 150 92 206 L110 206 C124 150 116 106 96 68 Z M122 62 C138 104 144 150 132 212 L150 212 C164 150 158 100 138 58 Z M164 72 C180 110 186 150 174 206 L192 206 C206 150 198 106 180 68 Z' },
  { id: 'chevron', label: 'Chevron', colors: ['#8B1E3F', '#E9C46A'], wall: 'damask', emblem: 'M56 92 L128 144 L200 92 V124 L128 176 L56 124 Z M56 144 L128 196 L200 144 V170 L128 222 L56 170 Z' },
];

export const presetOf = (id: string) => LOGO_PRESETS.find((p) => p.id === id);

/** A preset badge as an SVG, in its own colours or the ones given. `uid` keeps gradients apart when several share a page. */
export function presetLogoSvg(id: string, size: number, uid = 'pl', colors?: [string, string]): string | null {
  const p = presetOf(id);
  if (!p) return null;
  const [main, mark] = colors ?? p.colors;
  const line = deep(main, 0.72);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-8 -8 272 272"><defs><linearGradient id="${uid}g" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="${toward(main, 0.22, '#FFFFFF')}"/><stop offset="1" stop-color="${deep(main, 0.3)}"/></linearGradient></defs>
<path d="${SHIELD}" fill="url(#${uid}g)" stroke="${line}" stroke-width="12" stroke-linejoin="round"/>
<path d="M44 52 L128 26 L212 52" fill="none" stroke="#FFFFFF" stroke-opacity="0.3" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
<path d="${p.emblem}" fill="${mark}" fill-rule="evenodd" stroke="${line}" stroke-width="7" stroke-linejoin="round"/></svg>`;
}
