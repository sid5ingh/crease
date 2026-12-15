import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, Ellipse, G, LinearGradient as SvgLinearGradient, Line, RadialGradient, Rect, Stop } from 'react-native-svg';
import { teamOfSeries, type XIPick } from '../engine/ratings.ts';
import type { Match } from '../engine/types.ts';
import { font, type } from '../theme.ts';
import { PlayerAvatar } from './Avatar.tsx';
import { PressableScale } from './ui.tsx';

/** "Siddharth Singh" → "Siddharth S.", so names fit under a fielder. */
const short = (name: string) => {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
};

// The ground from above, taller than wide (the pitch runs up the page): positions as percentages of the box.
const RATIO = 1.18;
const BOWLER = { x: 50, y: 27 };
const KEEPER = { x: 50, y: 71 };
/** The rest of the field, the busiest places first: they go to the best-rated players left. */
const FIELD_SPOTS = [
  { x: 77, y: 70 }, // slip
  { x: 33, y: 15 }, // mid-off
  { x: 67, y: 15 }, // mid-on
  { x: 15, y: 37 }, // cover
  { x: 85, y: 37 }, // midwicket
  { x: 13, y: 55 }, // point
  { x: 87, y: 52 }, // square leg
  { x: 28, y: 87 }, // third man
  { x: 72, y: 87 }, // fine leg
];

type Placed = { p: XIPick; x: number; y: number; at: 'bowler' | 'keeper' | 'field' };

/**
 * Puts the XI on the field: their best bowler at the bowling end, the keeper behind the stumps, and everyone else in the
 * ring by rating, the best in the busiest places.
 */
function place(xi: XIPick[]): Placed[] {
  const left = [...xi].sort((a, b) => b.rating - a.rating);
  const take = (p?: XIPick) => (p ? left.splice(left.indexOf(p), 1)[0] : undefined);
  // The gloves first, so a keeper who also bowls is never sent to the bowling end instead.
  const keeper = take(left.find((p) => p.keeper) ?? [...left].reverse().find((p) => p.role === 'bat'));
  const bowler = take(left.find((p) => p.role === 'bowl') ?? left.find((p) => p.role === 'ar'));
  const out: Placed[] = [];
  if (bowler) out.push({ p: bowler, ...BOWLER, at: 'bowler' });
  if (keeper) out.push({ p: keeper, ...KEEPER, at: 'keeper' });
  left.forEach((p, i) => FIELD_SPOTS[i] && out.push({ p, ...FIELD_SPOTS[i], at: 'field' }));
  return out;
}

/** The ground: mown stripes, the rope, the thirty-yard ring, and the pitch with its creases and stumps. */
function Ground() {
  const H = 100 * RATIO;
  const stripes = Array.from({ length: 10 }, (_, i) => i);
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 100 ${H}`} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id="xiGrass" cx="50" cy={H / 2} r="70" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#3E9A4E" />
          <Stop offset="1" stopColor="#1C5A2C" />
        </RadialGradient>
        <SvgLinearGradient id="xiPitch" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#E3D3A4" />
          <Stop offset="1" stopColor="#CDB880" />
        </SvgLinearGradient>
        <ClipPath id="xiOval">
          <Ellipse cx="50" cy={H / 2} rx="49.5" ry={H / 2 - 0.5} />
        </ClipPath>
      </Defs>
      <Ellipse cx="50" cy={H / 2} rx="49.5" ry={H / 2 - 0.5} fill="url(#xiGrass)" />
      <G clipPath="url(#xiOval)">
        {stripes.map((i) => (i % 2 ? <Rect key={i} x={i * 10} y="0" width="10" height={H} fill="#FFFFFF" opacity={0.045} /> : null))}
      </G>
      {/* The rope, just inside the edge. */}
      <Ellipse cx="50" cy={H / 2} rx="47" ry={H / 2 - 3} fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={0.7} />
      {/* The thirty-yard circle. */}
      <Ellipse cx="50" cy={H / 2} rx="29" ry="35" fill="none" stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={0.5} strokeDasharray="1.6 1.6" />
      {/* The pitch, its creases and the stumps at each end. */}
      <Rect x="45.5" y={H / 2 - 15} width="9" height="30" rx="0.8" fill="url(#xiPitch)" />
      <Line x1="44" y1={H / 2 - 12} x2="56" y2={H / 2 - 12} stroke="#FFFFFF" strokeWidth={0.45} />
      <Line x1="44" y1={H / 2 + 12} x2="56" y2={H / 2 + 12} stroke="#FFFFFF" strokeWidth={0.45} />
      <Rect x="48.6" y={H / 2 - 13.9} width="2.8" height="0.9" fill="#5A3A18" />
      <Rect x="48.6" y={H / 2 + 13} width="2.8" height="0.9" fill="#5A3A18" />
    </Svg>
  );
}

/**
 * The best XI from these matches (a series, a season) out on the field, each with the average rating that picked them;
 * the best of them wears the gold. A player opens their page.
 */
export function TeamXI({ matches }: { matches: Match[] }) {
  const placed = useMemo(() => place(teamOfSeries(matches)), [matches]);
  if (placed.length < 2) return null;
  const top = Math.max(...placed.map((x) => x.p.rating));
  return (
    <View style={styles.wrap}>
      <View style={styles.field}>
        <Ground />
        {placed.map(({ p, x, y, at }) => {
          const best = p.rating === top;
          return (
            <PressableScale
              key={p.key}
              scaleTo={0.92}
              wrapStyle={[styles.spot, { left: `${x}%`, top: `${y}%` }]}
              onPress={() => router.push({ pathname: '/player/[key]', params: { key: p.key } })}
              accessibilityLabel={`${p.name}${at === 'keeper' ? ', keeping wicket' : at === 'bowler' ? ', bowling' : ''}, rated ${p.rating.toFixed(1)}`}
              style={styles.cell}
            >
              <View style={[styles.ring, best && styles.ringTop]}>
                <PlayerAvatar name={p.name} size={40} />
                <View style={[styles.rate, best && styles.rateTop]}>
                  <Text style={styles.rateText}>{p.rating.toFixed(1)}</Text>
                </View>
              </View>
              <Text style={styles.name} numberOfLines={1}>
                {short(p.name)}
              </Text>
              {at !== 'field' && <Text style={styles.tag}>{at === 'keeper' ? 'KEEPER' : 'BOWLER'}</Text>}
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const SPOT_W = 84;

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  field: { width: '100%', maxWidth: 460, aspectRatio: 1 / RATIO },
  spot: { position: 'absolute', width: SPOT_W, marginLeft: -SPOT_W / 2, marginTop: -24 },
  cell: { alignItems: 'center' },
  ring: { borderRadius: 24, padding: 2, backgroundColor: 'rgba(255,255,255,0.9)', boxShadow: '0px 3px 8px rgba(0,0,0,0.3)' },
  ringTop: { backgroundColor: '#E8CB8A' },
  rate: { position: 'absolute', right: -10, bottom: -4, borderRadius: 9, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: '#FFFFFF' },
  rateTop: { backgroundColor: '#E8CB8A' },
  rateText: { color: '#0B1A10', fontSize: 10, ...font.heavy, ...type.num },
  name: { color: '#FFFFFF', fontSize: 12, ...font.bold, marginTop: 4, textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  tag: { color: '#E8CB8A', fontSize: 9, letterSpacing: 1, ...font.heavy, textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 3 },
});
