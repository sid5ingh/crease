// The wallpapers a chosen logo brings with it, after the papers heritage houses print: fine antique-gold line work,
// layered (a keyline inside every rule, beads on every ring, a laurel round every crest), laid as a seamless repeat
// with the side's own emblem worked into it. Six papers, so sides read apart by pattern as well as colour:
// - ogee: the onion lattice of a damask, rosettes where it pinches, the emblem in a laurel cartouche in one cell and a
//   damask flower in the next.
// - trellis: a double-ruled diamond trellis, a sparkle at every crossing, the emblem and a quatrefoil in turn.
// - deco: Art Deco arches, each with a sunburst and the emblem at its foot, stepped fans in the spandrels.
// - crest: the emblem in a beaded double ring wrapped in laurel, rosettes at the corners, dotted ribbons between.
// - regency: a broad ornamental stripe, double bordered, the emblem in a lozenge, between pinstripes and beading.
// - guilloche: the engine-turned lines of a banknote or a watch dial, the emblem in an oval cartouche.
// Each is SVG markup for a <pattern> of `w` by `h`, drawn in one colour; the page sets how strongly it shows.

export type Paper = 'ogee' | 'trellis' | 'deco' | 'crest' | 'regency' | 'guilloche';

const n = (v: number) => Math.round(v * 10) / 10;

/** The emblem (drawn on the badge's 256 square, centred near 128,136) at x, y, `s` of its size, turned. */
const mark = (d: string, x: number, y: number, s: number, c: string, turn = 0) =>
  `<path d="${d}" fill="${c}" fill-rule="evenodd" transform="translate(${n(x)} ${n(y)}) rotate(${turn}) scale(${s}) translate(-128 -136)"/>`;

const ring = (cx: number, cy: number, r: number, w: number, c: string) => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const dot = (cx: number, cy: number, r: number, c: string) => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${r}" fill="${c}"/>`;
const line = (d: string, w: number, c: string, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;

/** Beads round a circle. */
const beads = (cx: number, cy: number, r: number, count: number, size: number, c: string) =>
  Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return dot(cx + r * Math.cos(a), cy + r * Math.sin(a), size, c);
  }).join('');

/** An almond leaf, `len` long, from (x, y) pointing at `deg` (0 is up). */
const leaf = (x: number, y: number, deg: number, len: number, c: string) => {
  const k = len / 14;
  return `<path d="M0 0 Q4.6 -6.5 0 -14 Q-4.6 -6.5 0 0 Z" fill="${c}" transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)}) scale(${n(k)})"/>`;
};

/** A laurel branch: leaves along an arc round (cx, cy) on one side, from the foot up, with its stem. */
const laurel = (cx: number, cy: number, r: number, side: 1 | -1, count: number, from: number, to: number, len: number, c: string) => {
  const pts = Array.from({ length: count }, (_, i) => {
    const th = ((from + ((to - from) * i) / (count - 1)) * Math.PI) / 180;
    return { x: cx - side * r * Math.sin(th), y: cy + r * Math.cos(th), th };
  });
  const stem = `M${pts.map((p) => `${n(p.x)} ${n(p.y)}`).join(' L')}`;
  return (
    line(stem, 1, c) +
    pts.map((p) => leaf(p.x, p.y, -side * ((p.th * 180) / Math.PI) - side * 22, len, c)).join('') +
    pts.filter((_, i) => i % 2).map((p) => leaf(p.x, p.y, -side * ((p.th * 180) / Math.PI) + side * 42, len * 0.8, c)).join('')
  );
};

/** A rosette: eight petals round a bead, in a fine ring. */
const rosette = (cx: number, cy: number, r: number, c: string) =>
  Array.from({ length: 8 }, (_, i) => `<ellipse cx="${n(cx)}" cy="${n(cy - r * 0.55)}" rx="${n(r * 0.2)}" ry="${n(r * 0.42)}" fill="${c}" transform="rotate(${i * 45} ${n(cx)} ${n(cy)})"/>`).join('') +
  dot(cx, cy, r * 0.18, c) +
  ring(cx, cy, r, 0.8, c);

/** A four-point sparkle. */
const sparkle = (cx: number, cy: number, r: number, c: string) => {
  const t = r * 0.18;
  return `<path d="M${n(cx)} ${n(cy - r)} L${n(cx + t)} ${n(cy - t)} L${n(cx + r)} ${n(cy)} L${n(cx + t)} ${n(cy + t)} L${n(cx)} ${n(cy + r)} L${n(cx - t)} ${n(cy + t)} L${n(cx - r)} ${n(cy)} L${n(cx - t)} ${n(cy - t)} Z" fill="${c}"/>`;
};

/** A damask flower: a tall bud between two curled acanthus leaves, `s` of its 60-high size, standing on (x, y). */
const flower = (x: number, y: number, s: number, c: string, flip = false) =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${s} ${flip ? -s : s})">` +
  `<path d="M0 -58 C-7 -44 -8 -30 0 -14 C8 -30 7 -44 0 -58 Z" fill="${c}"/>` +
  line('M0 -14 C-6 -18 -20 -20 -26 -30 C-30 -38 -22 -46 -16 -40 C-12 -36 -16 -31 -20 -34', 2, c) +
  line('M0 -14 C6 -18 20 -20 26 -30 C30 -38 22 -46 16 -40 C12 -36 16 -31 20 -34', 2, c) +
  line('M0 -14 C-4 -8 -14 -6 -18 0 M0 -14 C4 -8 14 -6 18 0 M0 -14 V0', 1.4, c) +
  dot(0, -64, 2.4, c) +
  `</g>`;

/** The ogee: the onion between (cx, cy-h/2), (cx+w/2, cy), (cx, cy+h/2), (cx-w/2, cy). */
const ogee = (cx: number, cy: number, w: number, h: number) => {
  const [x0, x1, y0, y1] = [cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2];
  return `M${cx} ${y0} C${cx} ${n(y0 + h * 0.2)} ${x1} ${n(cy - h * 0.2)} ${x1} ${cy} C${x1} ${n(cy + h * 0.2)} ${cx} ${n(y1 - h * 0.2)} ${cx} ${y1} C${cx} ${n(y1 - h * 0.2)} ${x0} ${n(cy + h * 0.2)} ${x0} ${cy} C${x0} ${n(cy - h * 0.2)} ${cx} ${n(y0 + h * 0.2)} ${cx} ${y0} Z`;
};

function ogeePaper(d: string, c: string) {
  const W = 168;
  const H = 216;
  const cells = [
    [W / 2, H / 2],
    [0, 0],
    [W, 0],
    [0, H],
    [W, H],
  ] as const;
  const lattice = cells.map(([x, y]) => line(ogee(x, y, W, H), 2.4, c) + `<path d="${ogee(x, y, W * 0.86, H * 0.88)}" fill="none" stroke="${c}" stroke-width="0.9"/>`).join('');
  // Where the lattice pinches: a rosette in a bead ring.
  const knots = [
    [W / 2, 0],
    [W / 2, H],
    [0, H / 2],
    [W, H / 2],
  ]
    .map(([x, y]) => rosette(x!, y!, 9, c) + beads(x!, y!, 14, 12, 1.1, c))
    .join('');
  // The emblem in a laurel cartouche, in the middle cell.
  const [cx, cy] = [W / 2, H / 2];
  const cartouche =
    ring(cx, cy, 30, 1.8, c) +
    ring(cx, cy, 26, 0.8, c) +
    mark(d, cx, cy + 1, 0.15, c) +
    laurel(cx, cy, 36, 1, 7, 20, 150, 9, c) +
    laurel(cx, cy, 36, -1, 7, 20, 150, 9, c) +
    dot(cx, cy - 44, 2.2, c) +
    dot(cx - 6, cy - 42, 1.4, c) +
    dot(cx + 6, cy - 42, 1.4, c);
  // A damask flower in the corner cells (whole once the paper repeats): up from the cell's foot, down from its head.
  const flowers = [
    [0, 0],
    [W, 0],
    [0, H],
    [W, H],
  ]
    .map(([x, y]) => flower(x!, y! + 46, 0.62, c) + flower(x!, y! - 46, 0.62, c, true) + dot(x!, y!, 3, c) + ring(x!, y!, 8, 0.9, c))
    .join('');
  return { w: W, h: H, body: lattice + knots + cartouche + flowers };
}

function trellisPaper(d: string, c: string) {
  const S = 120;
  const h = S / 2;
  // The trellis: each rule doubled by a fine keyline either side.
  const rules = [0, S].flatMap((o) => [`M${-h + o} ${-h} L${S + h + o} ${S + h}`, `M${S + h - o} ${-h} L${-h - o} ${S + h}`]);
  const off = 4.2;
  const trellis = [
    ...[`M0 0 L${S} ${S}`, `M${S} 0 L0 ${S}`, `M${-h} ${h} L${h} ${S + h}`, `M${h} ${-h} L${S + h} ${h}`, `M${S + h} ${h} L${h} ${S + h}`, `M${h} ${-h} L${-h} ${h}`].map((p) => line(p, 1.8, c)),
    ...[
      `M0 ${-off * 1.41} L${S} ${S - off * 1.41}`,
      `M0 ${off * 1.41} L${S} ${S + off * 1.41}`,
      `M${S} ${-off * 1.41} L0 ${S - off * 1.41}`,
      `M${S} ${off * 1.41} L0 ${S + off * 1.41}`,
      `M${-h} ${h - off * 1.41} L${h} ${S + h - off * 1.41}`,
      `M${-h} ${h + off * 1.41} L${h} ${S + h + off * 1.41}`,
      `M${h} ${-h - off * 1.41} L${S + h} ${h - off * 1.41}`,
      `M${h} ${-h + off * 1.41} L${S + h} ${h + off * 1.41}`,
      `M${S + h} ${h - off * 1.41} L${h} ${S + h - off * 1.41}`,
      `M${S + h} ${h + off * 1.41} L${h} ${S + h + off * 1.41}`,
      `M${h} ${-h - off * 1.41} L${-h} ${h - off * 1.41}`,
      `M${h} ${-h + off * 1.41} L${-h} ${h + off * 1.41}`,
    ].map((p) => line(p, 0.7, c)),
  ].join('');
  void rules;
  // A sparkle in a bead at every crossing.
  const crossings = [
    [0, 0],
    [S, 0],
    [0, S],
    [S, S],
    [h, h],
  ]
    .map(([x, y]) => dot(x!, y!, 6.5, c) + sparkle(x!, y!, 14, c) + ring(x!, y!, 9.5, 0.8, c))
    .join('');
  // In the diamonds, the emblem in a fine ring, and a quatrefoil, in turn.
  const quatrefoil = (x: number, y: number) =>
    [0, 90, 180, 270].map((a) => `<circle cx="${n(x + 11 * Math.cos((a * Math.PI) / 180))}" cy="${n(y + 11 * Math.sin((a * Math.PI) / 180))}" r="9" fill="none" stroke="${c}" stroke-width="1.6"/>`).join('') +
    rosette(x, y, 6, c) +
    [45, 135, 225, 315].map((a) => dot(x + 19 * Math.cos((a * Math.PI) / 180), y + 19 * Math.sin((a * Math.PI) / 180), 1.6, c)).join('');
  const emblems = [
    [h, 0],
    [h, S],
  ]
    .map(([x, y]) => ring(x!, y!, 24, 1.4, c) + beads(x!, y!, 28, 20, 1, c) + mark(d, x!, y!, 0.13, c))
    .join('');
  const flowers = [
    [0, h],
    [S, h],
  ]
    .map(([x, y]) => quatrefoil(x!, y!))
    .join('');
  return { w: S, h: S, body: trellis + crossings + emblems + flowers };
}

function decoPaper(d: string, c: string) {
  const W = 104;
  const H = 136;
  const cx = W / 2;
  // An arch, its keyline, and a stepped plinth at its foot.
  const arch = line(`M10 ${H} V58 A42 42 0 0 1 94 58 V${H}`, 2.2, c) + line(`M16 ${H} V58 A36 36 0 0 1 88 58 V${H}`, 0.8, c);
  // The sunburst inside it, from a half disc, and the emblem at its foot.
  const rays = Array.from({ length: 11 }, (_, i) => {
    const a = Math.PI + (Math.PI * (i + 1)) / 12;
    return line(`M${n(cx + 14 * Math.cos(a))} ${n(78 + 14 * Math.sin(a))} L${n(cx + 32 * Math.cos(a))} ${n(78 + 32 * Math.sin(a))}`, i % 2 ? 0.8 : 1.6, c);
  }).join('');
  const sun = `<path d="M${cx - 10} 78 A10 10 0 0 1 ${cx + 10} 78 Z" fill="${c}"/>` + line(`M${cx - 34} 78 H${cx + 34}`, 1, c) + rays;
  const foot = ring(cx, 108, 15, 1.4, c) + mark(d, cx, 108, 0.09, c) + line(`M22 ${H - 4} H${W - 22} M28 ${H - 9} H${W - 28}`, 1.2, c);
  // A stepped fan in each spandrel (whole where two arches meet), and fluting down the piers.
  const fan = (x: number) =>
    [12, 18, 24].map((r) => line(`M${x - r} 0 A${r} ${r} 0 0 0 ${x + r} 0`, r === 24 ? 1.6 : 0.9, c)).join('') +
    Array.from({ length: 5 }, (_, i) => {
      const a = (Math.PI * (i + 1)) / 6;
      return line(`M${n(x + 6 * Math.cos(a))} ${n(6 * Math.sin(a))} L${n(x + 12 * Math.cos(a))} ${n(12 * Math.sin(a))}`, 0.9, c);
    }).join('') +
    dot(x, 0, 3, c);
  const piers = [0, W].map((x) => line(`M${x} 30 V${H} M${x - 4} 34 V${H} M${x + 4} 34 V${H}`, 0.8, c) + `<path d="M${x} 26 L${x + 5} 32 L${x} 38 L${x - 5} 32 Z" fill="${c}"/>`).join('');
  const crown = line(`M${cx - 6} 10 L${cx} 4 L${cx + 6} 10`, 1.2, c) + dot(cx, 14, 1.8, c);
  return { w: W, h: H, body: arch + sun + foot + fan(0) + fan(W) + piers + crown };
}

function crestPaper(d: string, c: string) {
  const S = 200;
  const m = S / 2;
  // A struck medal: a milled edge of fine ticks between two rings, beads outside it, the emblem large inside, laurel round.
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2;
    return `M${n(m + 43 * Math.cos(a))} ${n(m + 43 * Math.sin(a))} L${n(m + 48 * Math.cos(a))} ${n(m + 48 * Math.sin(a))}`;
  }).join(' ');
  const medallion =
    beads(m, m, 53, 36, 1.3, c) +
    ring(m, m, 49.5, 1.4, c) +
    line(ticks, 0.8, c) +
    ring(m, m, 41.5, 2.2, c) +
    ring(m, m, 37, 0.7, c) +
    mark(d, m, m + 1, 0.23, c) +
    laurel(m, m, 64, 1, 8, 30, 150, 12, c) +
    laurel(m, m, 64, -1, 8, 30, 150, 12, c) +
    line(`M${m - 10} ${m + 68} C${m - 4} ${m + 61} ${m + 4} ${m + 61} ${m + 10} ${m + 68}`, 1.4, c) +
    sparkle(m, m - 66, 8, c);
  // Rosettes at the corners, whole once the paper repeats.
  const corners = [
    [0, 0],
    [S, 0],
    [0, S],
    [S, S],
  ]
    .map(([x, y]) => rosette(x!, y!, 15, c) + beads(x!, y!, 21, 16, 1.1, c))
    .join('');
  // Dotted ribbons from the rosettes toward the medallion, and a small sparkle at each edge's middle.
  const ribbons = [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ]
    .map(([sx, sy]) => {
      const x0 = sx! > 0 ? 0 : S;
      const y0 = sy! > 0 ? 0 : S;
      return Array.from({ length: 5 }, (_, i) => dot(x0 + sx! * (28 + i * 6.5), y0 + sy! * (28 + i * 6.5), i % 2 ? 1 : 1.7, c)).join('');
    })
    .join('');
  const edges = [
    [m, 0],
    [m, S],
    [0, m],
    [S, m],
  ]
    .map(([x, y]) => sparkle(x!, y!, 8, c) + ring(x!, y!, 4, 0.8, c))
    .join('');
  return { w: S, h: S, body: corners + ribbons + edges + medallion };
}

function regencyPaper(d: string, c: string) {
  const W = 96;
  const H = 184;
  const [a, b] = [10, 58];
  const mid = (a + b) / 2;
  // The broad stripe: double borders, and a row of beads just inside each.
  const band =
    line(`M${a} 0 V${H} M${b} 0 V${H}`, 2, c) +
    line(`M${a + 4} 0 V${H} M${b - 4} 0 V${H}`, 0.7, c) +
    Array.from({ length: 12 }, (_, i) => dot(a + 7.5, 8 + i * (H / 12), 0.9, c) + dot(b - 7.5, 8 + i * (H / 12), 0.9, c)).join('');
  // The emblem in a lozenge with scrolls above and below; a fleur on the half drop.
  const loz = (y: number) =>
    line(`M${mid} ${y - 34} L${mid + 18} ${y} L${mid} ${y + 34} L${mid - 18} ${y} Z`, 1.6, c) +
    line(`M${mid} ${y - 29} L${mid + 14} ${y} L${mid} ${y + 29} L${mid - 14} ${y} Z`, 0.6, c) +
    mark(d, mid, y, 0.1, c) +
    line(`M${mid} ${y - 34} C${mid - 6} ${y - 40} ${mid - 14} ${y - 38} ${mid - 13} ${y - 44} M${mid} ${y - 34} C${mid + 6} ${y - 40} ${mid + 14} ${y - 38} ${mid + 13} ${y - 44}`, 1.2, c) +
    line(`M${mid} ${y + 34} C${mid - 6} ${y + 40} ${mid - 14} ${y + 38} ${mid - 13} ${y + 44} M${mid} ${y + 34} C${mid + 6} ${y + 40} ${mid + 14} ${y + 38} ${mid + 13} ${y + 44}`, 1.2, c) +
    dot(mid, y - 48, 1.8, c) +
    dot(mid, y + 48, 1.8, c);
  const fleur = (y: number) => flower(mid, y + 22, 0.42, c) + flower(mid, y - 22, 0.42, c, true) + dot(mid, y, 2.4, c);
  // Between the stripes: pinstripes, the middle one beaded.
  const pins = line(`M${b + 12} 0 V${H} M${W + a - 12} 0 V${H}`, 0.7, c) + line(`M${(b + W + a) / 2} 0 V${H}`, 1.4, c) + Array.from({ length: 8 }, (_, i) => dot((b + W + a) / 2, 11.5 + i * 23, 2, c)).join('');
  return { w: W, h: H, body: band + loz(H / 4) + fleur((H * 3) / 4) + pins };
}

function guillochePaper(d: string, c: string) {
  const W = 200;
  const H = 120;
  // Two families of fine waves, a half period apart, crossing into the rosette mesh of an engraved plate.
  const wave = (y0: number, amp: number, phase: number) =>
    `M0 ${n(y0 + amp * Math.sin(phase))} ` +
    Array.from({ length: 40 }, (_, i) => {
      const x = ((i + 1) / 40) * W;
      return `L${n(x)} ${n(y0 + amp * Math.sin((2 * Math.PI * x) / W + phase))}`;
    }).join(' ');
  const lines = Array.from({ length: 12 }, (_, k) => {
    const y = k * (H / 12);
    return line(wave(y, 13, 0), 0.75, c) + line(wave(y + 5, 13, Math.PI), 0.75, c);
  }).join('');
  // The emblem in an oval cartouche, on the half drop: the paper's one still point.
  const cart = (x: number, y: number) =>
    `<ellipse cx="${x}" cy="${y}" rx="26" ry="30" fill="${c}" fill-opacity="0"/>` +
    `<ellipse cx="${x}" cy="${y}" rx="24" ry="28" fill="none" stroke="${c}" stroke-width="2"/>` +
    `<ellipse cx="${x}" cy="${y}" rx="20" ry="24" fill="none" stroke="${c}" stroke-width="0.7"/>` +
    mark(d, x, y, 0.11, c) +
    beads(x, y, 30, 22, 0.9, c);
  return { w: W, h: H, body: `<g opacity="0.7">${lines}</g>` + cart(50, 30) + cart(150, 90) };
}

export function paper(kind: Paper, emblem: string, colour: string): { w: number; h: number; body: string } {
  switch (kind) {
    case 'ogee':
      return ogeePaper(emblem, colour);
    case 'trellis':
      return trellisPaper(emblem, colour);
    case 'deco':
      return decoPaper(emblem, colour);
    case 'crest':
      return crestPaper(emblem, colour);
    case 'regency':
      return regencyPaper(emblem, colour);
    case 'guilloche':
      return guillochePaper(emblem, colour);
  }
}
