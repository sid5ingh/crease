import type { Paper } from './papers.ts';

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
/** A side's look. A badge always wears its own colours as they are now; only a picture keeps the ones picked from it. */
export const teamLookOf = (name?: string | null): TeamLook | undefined => {
  const look = name ? looks[lookKey(name)] : undefined;
  if (!look || !('preset' in look.logo)) return look;
  const preset = presetOf(look.logo.preset);
  return preset ? { ...look, colors: preset.colors } : look;
};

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

export type LogoShape = 'shield' | 'escutcheon' | 'roundel';

export type LogoPreset = {
  id: string;
  label: string;
  /** The enamel (a deep jewel tone) and the metal (gold, silver, copper…) the badge, the page and its paper are made of. */
  colors: [string, string];
  shape: LogoShape;
  /** The wallpaper the logo brings with it. */
  paper: Paper;
  emblem: string;
};

const star = (cx: number, cy: number, R: number, r: number) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r : R;
    return `${(cx + d * Math.cos(a)).toFixed(1)} ${(cy + d * Math.sin(a)).toFixed(1)}`;
  }).join(' L')} Z`;
const circle = (cx: number, cy: number, r: number) => `M${cx} ${cy - r} a${r} ${r} 0 1 1 0 ${2 * r} a${r} ${r} 0 1 1 0 ${-2 * r} Z`;
/** A polygon turned about the badge's centre by `deg`. */
const turned = (points: [number, number][], deg: number) => {
  const a = (deg * Math.PI) / 180;
  return `M${points.map(([x, y]) => `${(128 + (x - 128) * Math.cos(a) - (y - 136) * Math.sin(a)).toFixed(1)} ${(136 + (x - 128) * Math.sin(a) + (y - 136) * Math.cos(a)).toFixed(1)}`).join(' L')} Z`;
};
/** A path drawn for the right half, and its mirror on the left (absolute M, L, C, S, Q commands only). */
const both = (d: string) => `${d} ${d.replace(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g, (_, x: string, y: string) => `${256 - Number(x)} ${y}`)}`;
const BAT: [number, number][] = [[122, 40], [134, 40], [134, 84], [146, 92], [146, 208], [128, 224], [110, 208], [110, 92], [122, 84]];
const SWORD: [number, number][] = [[117, 44], [128, 22], [139, 44], [140, 146], [168, 146], [168, 162], [138, 162], [138, 194], [146, 202], [146, 214], [110, 214], [110, 202], [118, 194], [118, 162], [88, 162], [88, 146], [116, 146]];
const wave = (y: number) => `M44 ${y} C68 ${y - 20} 92 ${y - 20} 116 ${y} S164 ${y + 20} 212 ${y} V${y + 20} C188 ${y + 40} 164 ${y + 40} 140 ${y + 20} S92 ${y} 44 ${y + 20} Z`;
const hexagon = (r: number) => `M${Array.from({ length: 6 }, (_, i) => {
  const a = Math.PI / 6 + (i * Math.PI) / 3;
  return `${(128 + r * Math.cos(a)).toFixed(1)} ${(136 + r * Math.sin(a)).toFixed(1)}`;
}).join(' L')} Z`;

// The metals.
const GOLD = '#C9A45C';
const CHAMPAGNE = '#E2C98F';
const BRASS = '#D4B062';
const SILVER = '#C3C9D1';
const COPPER = '#C8804E';
const BRONZE = '#B08D57';
const ROSE_GOLD = '#D9A38C';
const IVORY = '#EDE3CC';

/** The logos: each a heritage badge (a metal rim, a jewel enamel, the emblem engraved in metal) and the paper it brings. */
export const LOGO_PRESETS: LogoPreset[] = [
  { id: 'bolt', label: 'Bolt', colors: ['#1B3F8F', BRASS], shape: 'shield', paper: 'trellis', emblem: 'M150 46 L92 142 H130 L106 214 L172 110 H134 L160 46 Z' },
  { id: 'crown', label: 'Crown', colors: ['#4B1F6E', GOLD], shape: 'escutcheon', paper: 'ogee', emblem: `M62 170 L54 88 L96 122 L128 66 L160 122 L202 88 L194 170 Z M62 182 H194 V206 H62 Z ${circle(54, 80, 9)} ${circle(128, 56, 10)} ${circle(202, 80, 9)}` },
  { id: 'flame', label: 'Flame', colors: ['#8E1B1B', BRASS], shape: 'shield', paper: 'deco', emblem: 'M128 44 C154 92 194 112 186 162 C180 198 156 218 128 218 C100 218 76 198 70 162 C66 128 98 114 102 80 C116 102 124 108 128 44 Z M128 216 C112 210 104 196 106 180 C108 164 120 156 122 140 C134 156 150 166 150 184 C150 200 142 210 128 216 Z' },
  { id: 'star', label: 'Star', colors: ['#0F4D3A', CHAMPAGNE], shape: 'roundel', paper: 'crest', emblem: star(128, 138, 80, 33) },
  { id: 'bats', label: 'Bats', colors: ['#14284F', GOLD], shape: 'shield', paper: 'regency', emblem: `${turned(BAT, -32)} ${turned(BAT, 32)} ${circle(128, 62, 15)}` },
  { id: 'stumps', label: 'Stumps', colors: ['#1F5E36', IVORY], shape: 'escutcheon', paper: 'trellis', emblem: 'M82 94 H102 V214 H82 Z M118 94 H138 V214 H118 Z M154 94 H174 V214 H154 Z M76 70 H126 V84 H76 Z M130 70 H180 V84 H130 Z' },
  { id: 'ball', label: 'Ball', colors: ['#6E0F1F', IVORY], shape: 'roundel', paper: 'guilloche', emblem: `${circle(128, 136, 78)} M98 74 C118 106 118 166 98 198 L112 204 C132 168 132 104 112 68 Z M158 74 C138 106 138 166 158 198 L144 204 C124 168 124 104 144 68 Z` },
  { id: 'wings', label: 'Wings', colors: ['#0E5466', SILVER], shape: 'shield', paper: 'ogee', emblem: both('M134 150 C142 112 176 84 226 78 C218 88 210 94 200 98 C214 100 222 104 226 112 C212 116 200 118 188 118 C198 124 202 130 204 138 C190 138 178 136 168 132 C172 142 170 152 164 160 C152 156 142 154 134 150 Z') + ` ${circle(128, 148, 12)}` },
  { id: 'peaks', label: 'Peaks', colors: ['#1E2C4F', SILVER], shape: 'escutcheon', paper: 'regency', emblem: 'M38 204 L100 94 L130 146 L160 88 L218 204 Z M100 94 L116 122 L101 114 L88 124 Z M160 88 L178 120 L162 112 L148 124 Z' },
  { id: 'sun', label: 'Sun', colors: ['#8A3B0E', BRASS], shape: 'roundel', paper: 'deco', emblem: `${circle(128, 136, 36)} ${Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8;
    const r = i % 2 ? 70 : 86;
    const p = (d: number, o: number) => `${(128 + d * Math.cos(a + o)).toFixed(1)} ${(136 + d * Math.sin(a + o)).toFixed(1)}`;
    return `M${p(46, -0.1)} L${p(r, 0)} L${p(46, 0.1)} Z`;
  }).join(' ')}` },
  { id: 'claw', label: 'Claw', colors: ['#2A2A2E', COPPER], shape: 'shield', paper: 'guilloche', emblem: 'M78 70 C96 110 104 150 90 208 L110 208 C126 150 118 104 96 66 Z M120 60 C138 104 144 150 130 214 L150 214 C166 150 160 100 138 56 Z M164 70 C182 110 188 150 174 208 L194 208 C210 150 202 104 182 66 Z' },
  { id: 'chevron', label: 'Chevron', colors: ['#5C1530', GOLD], shape: 'escutcheon', paper: 'trellis', emblem: `M52 90 L128 144 L204 90 V124 L128 178 L52 124 Z M52 142 L128 196 L204 142 V172 L128 226 L52 172 Z ${star(128, 82, 20, 8)}` },
  { id: 'anchor', label: 'Anchor', colors: ['#0B2A4A', IVORY], shape: 'shield', paper: 'crest', emblem: `${circle(128, 60, 18)} ${circle(128, 60, 8)} M120 80 H136 V96 H164 V112 H136 V194 C158 190 174 178 182 160 L168 158 L192 136 L202 168 L190 164 C180 194 156 212 128 214 C100 212 76 194 66 164 L54 168 L64 136 L88 158 L74 160 C82 178 98 190 120 194 V112 H92 V96 H120 Z` },
  { id: 'trident', label: 'Trident', colors: ['#0D4F5C', BRASS], shape: 'escutcheon', paper: 'deco', emblem: 'M120 216 V120 C96 118 80 100 80 76 L68 84 L84 46 L100 84 L92 80 C94 96 104 104 120 106 V70 L112 74 L128 38 L144 74 L136 70 V106 C152 104 162 96 164 80 L156 84 L172 46 L188 84 L176 76 C176 100 160 118 136 120 V216 Z' },
  { id: 'paw', label: 'Paw', colors: ['#4A2A14', CHAMPAGNE], shape: 'roundel', paper: 'guilloche', emblem: `M128 130 C158 130 180 160 178 186 C176 208 152 208 128 202 C104 208 80 208 78 186 C76 160 98 130 128 130 Z ${circle(80, 114, 18)} ${circle(108, 80, 19)} ${circle(148, 80, 19)} ${circle(176, 114, 18)}` },
  { id: 'waves', label: 'Waves', colors: ['#0F3F66', SILVER], shape: 'shield', paper: 'regency', emblem: `${wave(84)} ${wave(126)} ${wave(168)}` },
  { id: 'gem', label: 'Gem', colors: ['#0E4A4A', SILVER], shape: 'roundel', paper: 'trellis', emblem: 'M86 74 H170 L208 120 L128 216 L48 120 Z M74 126 H182 L128 192 Z M98 82 L88 118 H120 Z M158 82 L168 118 H136 Z' },
  { id: 'tower', label: 'Tower', colors: ['#3B3F46', GOLD], shape: 'escutcheon', paper: 'ogee', emblem: 'M74 56 H98 V74 H116 V56 H140 V74 H158 V56 H182 V104 H74 Z M84 104 H172 V216 H84 Z M112 216 V176 C112 164 144 164 144 176 V216 Z M120 120 H136 V148 H120 Z' },
  { id: 'moon', label: 'Moon', colors: ['#1A1D3D', SILVER], shape: 'roundel', paper: 'crest', emblem: `M156 48 A90 90 0 1 0 156 224 A108 108 0 0 1 156 48 Z ${star(178, 100, 22, 9)} ${star(196, 156, 12, 5)}` },
  { id: 'leaf', label: 'Oak', colors: ['#244D24', BRASS], shape: 'shield', paper: 'ogee', emblem: 'M66 200 C66 120 118 60 198 54 C198 142 150 200 66 200 Z M80 192 L180 70 L186 76 L86 198 Z' },
  { id: 'feather', label: 'Quill', colors: ['#4D1F45', ROSE_GOLD], shape: 'escutcheon', paper: 'regency', emblem: 'M186 42 C124 56 84 110 80 170 L62 212 L74 216 L92 180 C150 176 190 120 186 42 Z M90 174 L172 66 L177 70 L96 178 Z' },
  { id: 'horns', label: 'Horns', colors: ['#4A1212', BRONZE], shape: 'shield', paper: 'deco', emblem: 'M48 62 C48 120 92 146 128 146 C164 146 208 120 208 62 C194 102 164 120 128 120 C92 120 62 102 48 62 Z M98 146 H158 L150 204 C142 220 114 220 106 204 Z' },
  { id: 'pattee', label: 'Cross', colors: ['#7A0F1F', GOLD], shape: 'escutcheon', paper: 'crest', emblem: 'M104 46 H152 L138 116 L120 116 Z M104 226 H152 L138 156 L120 156 Z M52 112 V160 L120 146 V126 Z M204 112 V160 L138 146 V126 Z M120 116 H138 V156 H120 Z' },
  { id: 'rose', label: 'Rose', colors: ['#6A1033', ROSE_GOLD], shape: 'roundel', paper: 'ogee', emblem: `${Array.from({ length: 5 }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    return circle(Math.round(128 + 44 * Math.cos(a)), Math.round(138 + 44 * Math.sin(a)), 34);
  }).join(' ')} ${circle(128, 138, 22)} ${circle(128, 138, 12)}` },
  { id: 'hive', label: 'Hive', colors: ['#2B1E0E', BRASS], shape: 'roundel', paper: 'trellis', emblem: `${hexagon(84)} ${hexagon(62)} ${hexagon(38)}` },
  { id: 'target', label: 'Target', colors: ['#1D3557', COPPER], shape: 'shield', paper: 'guilloche', emblem: `${circle(128, 136, 80)} ${circle(128, 136, 62)} ${circle(128, 136, 44)} ${circle(128, 136, 26)} ${circle(128, 136, 10)}` },
  { id: 'fleur', label: 'Fleur', colors: ['#152A5C', GOLD], shape: 'escutcheon', paper: 'ogee', emblem: `M128 36 C148 60 154 94 138 124 H118 C102 94 108 60 128 36 Z ${both('M140 124 C148 96 176 82 196 94 C212 106 206 130 188 132 C176 133 170 124 176 116 C166 118 156 126 152 136 Z M136 160 C146 176 162 186 178 186 C170 196 154 200 140 192 C134 184 134 172 136 160 Z')} M94 132 H162 V150 H94 Z M118 150 H138 L142 196 C136 208 120 208 114 196 Z` },
  { id: 'swords', label: 'Swords', colors: ['#2E3238', SILVER], shape: 'shield', paper: 'crest', emblem: `${turned(SWORD, -38)} ${turned(SWORD, 38)}` },
];

/** A picture's paper: the medallion crest, a star in it, since a picture can't be drawn as line work. */
export const PICTURE_EMBLEM = star(128, 136, 76, 32);

export const presetOf = (id: string) => LOGO_PRESETS.find((p) => p.id === id);

/** The three frames, each on the 256 square. */
const SHAPES: Record<LogoShape, string> = {
  shield: 'M128 6 C168 6 204 13 236 25 V116 C236 186 192 226 128 250 C64 226 20 186 20 116 V25 C52 13 88 6 128 6 Z',
  escutcheon: 'M22 14 H234 V118 C234 188 190 228 128 250 C66 228 22 188 22 118 Z',
  roundel: circle(128, 128, 120),
};

/**
 * A preset badge as an SVG, the way a heritage crest is struck: a polished metal rim, the enamel field inside it with a
 * soft sheen, a fine metal keyline inset, three small stars across a shield's chief or a beaded ring round a roundel,
 * and the emblem engraved in metal with a dark edge. In its own colours or the ones given; `uid` keeps gradients apart.
 */
export function presetLogoSvg(id: string, size: number, uid = 'pl', colors?: [string, string]): string | null {
  const p = presetOf(id);
  if (!p) return null;
  const [enamel, metal] = colors ?? p.colors;
  const shape = SHAPES[p.shape];
  const edge = deep(enamel, 0.72);
  const inset = (k: number) => `transform="translate(128 128) scale(${k}) translate(-128 -128)"`;
  const round = p.shape === 'roundel';
  const ornament = round
    ? Array.from({ length: 36 }, (_, i) => {
        const a = (i / 36) * Math.PI * 2;
        return `<circle cx="${(128 + 100 * Math.cos(a)).toFixed(1)}" cy="${(128 + 100 * Math.sin(a)).toFixed(1)}" r="2.6" fill="url(#${uid}m)"/>`;
      }).join('')
    : [
        [96, 48, 7],
        [128, 42, 9],
        [160, 48, 7],
      ]
        .map(([x, y, r]) => `<path d="${star(x!, y!, r!, r! * 0.42)}" fill="url(#${uid}m)"/>`)
        .join('');
  const emblemAt = round ? 'translate(128 130) scale(0.64) translate(-128 -136)' : 'translate(128 150) scale(0.62) translate(-128 -136)';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-6 -6 268 268"><defs>
<linearGradient id="${uid}m" x1="0.1" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="${toward(metal, 0.6, '#FFFFFF')}"/><stop offset="0.42" stop-color="${metal}"/><stop offset="0.55" stop-color="${deep(metal, 0.18)}"/><stop offset="1" stop-color="${deep(metal, 0.48)}"/></linearGradient>
<linearGradient id="${uid}f" x1="0.2" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="${toward(enamel, 0.16, '#FFFFFF')}"/><stop offset="1" stop-color="${deep(enamel, 0.5)}"/></linearGradient>
<radialGradient id="${uid}s" cx="0.32" cy="0.18" r="0.7"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.22"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
<linearGradient id="${uid}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.45"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>
</defs>
<path d="${shape}" fill="url(#${uid}m)" stroke="${edge}" stroke-width="5" stroke-linejoin="round"/>
<path d="${shape}" ${inset(0.9)} fill="url(#${uid}f)"/>
<path d="${shape}" ${inset(0.9)} fill="url(#${uid}s)"/>
<path d="${shape}" ${inset(0.83)} fill="none" stroke="url(#${uid}m)" stroke-width="2.4"/>
${ornament}
<g transform="${emblemAt}"><path d="${p.emblem}" fill="url(#${uid}m)" fill-rule="evenodd" stroke="${edge}" stroke-width="7" stroke-linejoin="round"/><path d="${p.emblem}" fill="url(#${uid}h)" fill-rule="evenodd"/></g></svg>`;
}
