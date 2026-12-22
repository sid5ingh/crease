import { Icon } from './Icon.tsx';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import Svg, { Path } from 'react-native-svg';
import { photoFor } from '../engine/photos.ts';
import { matchRatings } from '../engine/ratings.ts';
import { displayName, type MatchFigures, type PlayerOfMatch } from '../engine/stats.ts';
import type { Match } from '../engine/types.ts';
import { usePhotos } from '../store/sync.tsx';
import { colors, font, kitOf, space, type Kit } from '../theme.ts';
import { PopIn } from './motion.tsx';
import { useLayout } from './layout.tsx';
import { crestOf, TeamCrest } from './TeamCrest.tsx';
import { KitWall } from './Kit.tsx';
import { useFonts } from 'expo-font';
import { Anton_400Regular } from '@expo-google-fonts/anton';
import { MrsSaintDelafield_400Regular } from '@expo-google-fonts/mrs-saint-delafield';
import { AppMark } from './AppMark.tsx';
import { shareImage } from '../store/files.ts';
import { pictureFileName } from '../engine/backup.ts';
import { Button, PressableScale, Sheet, type ToastTone } from './ui.tsx';
import { LinearGradient } from 'expo-linear-gradient';

// The Player of the Match as a trophy card, on the full-time screen and at the top of every finished match's scorecard.

/** A photo with its background: the edges and the shoulders melt away, leaving the face and the player. */
const PHOTO_MASK = 'radial-gradient(ellipse 50% 52% at 50% 40%, #000 58%, rgba(0,0,0,0.6) 74%, transparent 100%)';
/** A true cut-out keeps its own outline; only the bottom fades, so the player stands on the grass, not cut off. */
const CUTOUT_MASK = 'linear-gradient(to bottom, #000 78%, transparent 100%)';

type Kind = 'cutout' | 'photo';
/** What each picture turned out to be, worked out once per picture and kept. */
const kinds = new Map<string, Kind>();

/**
 * Whether a picture is a real cut-out: most of the pixels around its edge are see-through. Anything else, a JPEG, a
 * PNG with its background, a screenshot with a few clear corners, is a photo with a background.
 */
function classify(uri: string): Promise<Kind> {
  const known = kinds.get(uri);
  if (known) return Promise.resolve(known);
  if (uri.startsWith('data:image/jpeg')) {
    kinds.set(uri, 'photo');
    return Promise.resolve('photo');
  }
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const n = 48;
      const canvas = document.createElement('canvas');
      canvas.width = n;
      canvas.height = n;
      const ctx = canvas.getContext('2d');
      let kind: Kind = 'photo';
      if (ctx) {
        ctx.drawImage(img, 0, 0, n, n);
        const { data } = ctx.getImageData(0, 0, n, n);
        let clear = 0;
        let edge = 0;
        for (let i = 0; i < n; i++)
          for (const [x, y] of [
            [i, 0],
            [i, n - 1],
            [0, i],
            [n - 1, i],
          ]) {
            edge++;
            if (data[(y * n + x) * 4 + 3] < 40) clear++;
          }
        kind = clear / edge > 0.5 ? 'cutout' : 'photo';
      }
      kinds.set(uri, kind);
      resolve(kind);
    };
    img.onerror = () => resolve('photo');
    img.src = uri;
  });
}

/** Whether a photo is a true cut-out (its background gone) or still a photo with one; undefined until known. */
export function usePhotoKind(uri?: string | null): Kind | undefined {
  const [kind, setKind] = useState<Kind | undefined>(() => (uri ? kinds.get(uri) : undefined));
  useEffect(() => {
    if (!uri || Platform.OS !== 'web') return;
    let live = true;
    setKind(kinds.get(uri));
    void classify(uri).then((k) => live && setKind(k));
    return () => {
      live = false;
    };
  }, [uri]);
  return kind;
}

/**
 * A player's photo standing free in a scene, filling its parent, feet at the bottom. A real cut-out keeps its outline
 * with only its foot fading into the grass; a photo that still has its background melts away at the edges, so it reads
 * as the player and not as a box. On the web it stays hidden for the moment it takes to tell which, then fades in.
 */
export function PlayerPhoto({ uri }: { uri: string }) {
  const [kind, setKind] = useState<Kind | undefined>(() => kinds.get(uri));
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let live = true;
    setKind(kinds.get(uri));
    void classify(uri).then((k) => live && setKind(k));
    return () => {
      live = false;
    };
  }, [uri]);
  if (Platform.OS === 'web') {
    const mask = kind === 'cutout' ? CUTOUT_MASK : PHOTO_MASK;
    // A plain <img> in a box that sits it at the foot: sized to the picture itself (no letterbox), so the fade follows
    // the picture's own edges. The browser's mask needs the real element, which React Native's Image doesn't pass on.
    return (
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', pointerEvents: 'none' }}>
        <img
          src={uri}
          alt=""
          style={{
            display: 'block',
            maxWidth: '100%',
            maxHeight: '100%',
            width: 'auto',
            height: 'auto',
            opacity: kind ? 1 : 0,
            transition: 'opacity 300ms ease-out',
            maskImage: mask,
            WebkitMaskImage: mask,
          }}
        />
      </div>
    );
  }
  return <Image source={{ uri }} resizeMode="contain" accessibilityIgnoresInvertColors style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />;
}

/** What they did, as poster labels ("30 RUNS", "2 SIXES", "4/22 WICKETS"): the bat or the ball first, whichever did more. */
function feats(l: MatchFigures): { value: string; label: string }[] {
  const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
  const bat: { value: string; label: string }[] = [];
  if (l.batting) {
    bat.push({ value: `${l.batting.runs}${l.batting.notOut ? '*' : ''}`, label: `RUNS (${l.batting.balls})` });
    if (l.batting.fours) bat.push({ value: String(l.batting.fours), label: plural(l.batting.fours, 'FOUR', 'FOURS') });
    if (l.batting.sixes) bat.push({ value: String(l.batting.sixes), label: plural(l.batting.sixes, 'SIX', 'SIXES') });
  }
  const ball = l.bowling?.wickets ? [{ value: `${l.bowling.wickets}/${l.bowling.runs}`, label: plural(l.bowling.wickets, 'WICKET', 'WICKETS') }] : [];
  // A wicket is worth about 20 runs, as the award's own scoring counts it.
  const ballFirst = (l.bowling?.wickets ?? 0) * 20 > (l.batting?.runs ?? 0);
  const field: { value: string; label: string }[] = [];
  if (l.catches) field.push({ value: String(l.catches), label: plural(l.catches, 'CATCH', 'CATCHES') });
  if (l.runOuts) field.push({ value: String(l.runOuts), label: plural(l.runOuts, 'RUN OUT', 'RUN OUTS') });
  if (l.stumpings) field.push({ value: String(l.stumpings), label: plural(l.stumpings, 'STUMPING', 'STUMPINGS') });
  return [...(ballFirst ? [...ball, ...bat] : [...bat, ...ball]), ...field];
}

/** Who the poster is for and what they did: a match's award, or a series' leader with the series added up. */
export type PosterAward = { key: string; name: string; team: string; summary: string; line: MatchFigures };

/** The award winner's rating out of 10 for this match. */
export const momRating = (match: Match, award: PlayerOfMatch) => matchRatings(match).get(award.key)?.rating;

// The poster's two faces: Anton, tall and heavy, for the letters and the numbers, and Mrs Saint Delafield, a pen's
// hand, for the name and the signature.
const POSTER = 'Anton_400Regular';
const HAND = 'MrsSaintDelafield_400Regular';
/** Anton's four capitals of POTM are about this many times their size across. */
const POTM_WIDTH = 2.5;

/** The colours a side's poster wears: its kit (base, gold, its one deep note and its wallpaper), or its crest's. */
function posterKit(team: string): { base: [string, string]; gold: string; type: string; note: string; kit?: Kit } {
  const kit = kitOf(team);
  if (kit) return { base: kit.base, gold: kit.gold, type: kit.type, note: kit.note, kit };
  const c = crestOf(team);
  return { base: [c.to, '#0B0B10'], gold: '#C9A45C', type: '#E8CB8A', note: c.from };
}

/** A signature for the player: their name in a pen's hand, with a flourish swept back under it. */
function Signature({ name, size, color }: { name: string; size: number; color: string }) {
  return (
    <View style={{ alignItems: 'flex-end' }}>
      <Text style={{ fontFamily: HAND, fontSize: size, lineHeight: size * 1.25, color, paddingHorizontal: size * 0.2 }} numberOfLines={1}>
        {displayName(name)}
      </Text>
      <Svg width={size * 4.4} height={size * 0.6} viewBox="0 0 220 30" style={{ marginTop: -size * 0.42 }}>
        <Path d="M214 6 C 200 20, 150 26, 96 21 C 58 17, 24 18, 6 26 C 40 15, 112 13, 168 17" stroke={color} strokeWidth={1.8} strokeLinecap="round" fill="none" />
      </Svg>
    </View>
  );
}

/** The rating, inked onto the player's picture like a rubber stamp. */
function RatingStamp({ rating, ink, k, paper }: { rating: number; ink: string; k: number; paper: string }) {
  return (
    <View style={[s.stamp, { borderColor: ink, backgroundColor: paper, transform: [{ rotate: '-11deg' }] }]}>
      <View style={[s.stampInner, { borderColor: ink }]}>
        <Text style={[s.stampLabel, { color: ink }]}>RATED</Text>
        <Text style={[s.stampValue, { color: ink, fontSize: 24 * k, lineHeight: 27 * k }]}>{rating.toFixed(1)}</Text>
        <Text style={[s.stampLabel, { color: ink }]}>OUT OF 10</Text>
      </View>
    </View>
  );
}

/**
 * The Player of the Match as a matchday poster in their side's kit: its colours and wallpaper, POTM in tall gold
 * letters, the player's first name written across them by hand, the player standing in front (their photo, or their
 * initials) with the rating stamped on, what they did as two-tone labels, and their signature. `match` adds a share
 * button; `still` is the copy that becomes the picture (no entrance, no button).
 */
export function MomAward({
  award,
  rating,
  onPress,
  disabled,
  picked,
  share,
  notify,
  still,
  title = 'PLAYER OF THE MATCH',
  letters: word = 'POTM',
  note,
}: {
  award: PosterAward;
  /** Their rating out of 10: for the match, or their average over a series. */
  rating?: number;
  onPress?: () => void;
  disabled?: boolean;
  /** Picked by hand rather than by Crease. */
  picked?: boolean;
  /** What the shared picture says under the card, and its file name: shows the share button. */
  share?: PosterShare;
  notify?: (text: string, tone?: ToastTone) => void;
  still?: boolean;
  /** The award's name across the top, and its letters behind the player. */
  title?: string;
  letters?: string;
  /** A word after the side's name, e.g. "3 MATCHES". */
  note?: string;
}) {
  const { name, team, summary } = award;
  const photo = photoFor(usePhotos(), name);
  const { wide } = useLayout();
  const [sharing, setSharing] = useState(false);
  const [fontsReady] = useFonts({ Anton_400Regular, MrsSaintDelafield_400Regular });
  const k = wide ? 1.25 : 1;
  const [width, setWidth] = useState(343 * k);
  const letters = Math.round((width - 28) / POTM_WIDTH);
  const look = posterKit(team);
  const list = feats(award.line);
  const words = displayName(name).trim().split(/\s+/);
  const first = words[0] ?? '';
  const initials = words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  const card = (
    <View style={[s.wrap, !fontsReady && { opacity: 0 }]}>
      <PressableScale
        scaleTo={0.98}
        disabled={disabled || still}
        dimWhenDisabled={false}
        onPress={onPress}
        accessibilityLabel={`${title.charAt(0)}${title.slice(1).toLowerCase()}: ${name}, ${team}${rating !== undefined ? `, rated ${rating.toFixed(1)} out of 10` : ''}. ${summary}`}
        style={[s.card, { height: 452 * k }]}
      >
        <View style={StyleSheet.absoluteFill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} />
        <LinearGradient colors={look.base} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
        {look.kit && <KitWall kit={look.kit} opacity={0.08} hold={1} gone={1} />}
        {/* A band of the side's own note behind the player, cut on the slant. */}
        <View style={[s.band, { width: 150 * k, backgroundColor: look.note }]} />
        <Text style={[s.kicker, { color: look.type }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[s.potm, { color: look.gold, opacity: 0.38, fontSize: letters, lineHeight: letters * 1.02 }]} numberOfLines={1}>
          {word}
        </Text>
        <Text style={[s.first, { fontSize: 88 * k, lineHeight: 116 * k, top: 84 * k, textShadowColor: look.base[1] }]} numberOfLines={1}>
          {first}
        </Text>
        {/* The player, standing on the foot of the poster, in front of the letters. */}
        <View style={[s.stage, photo ? { top: 40 * k, width: '88%' } : { top: 92 * k, width: '64%', justifyContent: 'flex-start', paddingTop: 66 * k }]}>
          {photo ? (
            <PlayerPhoto uri={photo} />
          ) : (
            <View style={[s.portrait, { width: 116 * k, height: 116 * k, borderRadius: 58 * k, borderColor: look.gold }]}>
              <LinearGradient colors={[look.note, look.base[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
              <Text style={[s.initials, { fontSize: 50 * k, color: look.type }]}>{initials}</Text>
            </View>
          )}
        </View>
        {/* The foot of the poster darkens into the side's base, so the signature and the labels read over the photo. */}
        <LinearGradient pointerEvents="none" colors={[`${look.base[1]}00`, `${look.base[1]}B3`, `${look.base[1]}F2`]} locations={[0, 0.45, 1]} style={[s.foot, { height: 210 * k }]} />
        {rating !== undefined && (
          // Stamped on the body, at the shoulder, clear of the face.
          <View style={[s.stampAt, photo ? { bottom: 76 * k, right: 12 * k } : { top: 250 * k, right: 16 * k }]}>
            <RatingStamp rating={rating} ink={look.type} k={k} paper={look.base[1]} />
          </View>
        )}
        {/* What they did, as two-tone labels: the figure on the side's note, the word in gold. */}
        <View style={[s.feats, { bottom: 24 * k }]}>
          {list.map((f) => (
            <View key={f.label} style={s.feat}>
              <View style={[s.featNum, { backgroundColor: look.note }]}>
                <Text style={[s.featValue, { fontSize: 28 * k, lineHeight: 34 * k }]}>{f.value}</Text>
              </View>
              <View style={s.featWord}>
                <Text style={[s.featLabel, { color: look.type, fontSize: 14 * k }]}>{f.label}</Text>
              </View>
            </View>
          ))}
        </View>
        {/* The signature and the side, at the foot on the right. */}
        <View style={[s.right, { bottom: 18 * k }]}>
          <Signature name={name} size={(photo ? 30 : 34) * k} color="#FFFFFF" />
          <View style={s.side}>
            <TeamCrest name={team} size={16} />
            <Text style={[s.sideText, { color: look.type }]} numberOfLines={1}>
              {team.toUpperCase()}
              {picked ? ' · PICKED' : ''}
              {note ? ` · ${note}` : ''}
            </Text>
          </View>
        </View>
      </PressableScale>
      {/* Outside the card's own button: a button can't hold another one. */}
      {share && !still && (
        <PressableScale accessibilityLabel="Share as a picture" scaleTo={0.88} hitSlop={8} onPress={() => setSharing(true)} wrapStyle={s.shareWrap} style={s.share}>
          <Icon name="share-social-outline" size={16} color="#FFFFFF" />
        </PressableScale>
      )}
      {share && !still && (
        <PosterShareSheet share={share} visible={sharing} onClose={() => setSharing(false)} notify={notify}>
          <MomAward award={award} rating={rating} picked={picked} title={title} letters={word} note={note} still />
        </PosterShareSheet>
      )}
    </View>
  );
  return still ? card : (
    <PopIn delay={250} turn={-2}>
      {card}
    </PopIn>
  );
}

/** The award as a picture: what it says under the card, and the file's name. */
export type PosterShare = { footer: string; fileName: string };

/** A match's award as a picture: under the card, who they played and when. */
export function matchShare(match: Match, award: PlayerOfMatch): PosterShare {
  const date = new Date(match.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  // The card already names the winner's side: the foot says who they played.
  const own = match.teams.find((t) => t.players.some((p) => p.id === award.id));
  const opponent = match.teams.find((t) => t.id !== own?.id)?.name ?? match.teams[1].name;
  return { footer: `v ${opponent}, ${date}`, fileName: pictureFileName(match, 'Player of the Match') };
}

/** Preview the award as a picture, with what it's for under it, and share it. */
function PosterShareSheet({ share, visible, onClose, notify, children }: { share: PosterShare; visible: boolean; onClose: () => void; notify?: (text: string, tone?: ToastTone) => void; children: ReactNode }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!ref.current) return;
    setBusy(true);
    try {
      const uri = await captureRef(ref, { format: 'png', quality: 1, result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile' });
      const result = await shareImage(uri, share.fileName);
      if (result === 'downloaded') notify?.('Picture saved to your downloads');
      onClose();
    } catch {
      notify?.('Couldn’t make the picture. Try again.', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Share card">
      <View style={{ gap: space.lg, paddingBottom: space.md }}>
        <View ref={ref} collapsable={false} style={s.poster}>
          {children}
          <View style={s.posterFoot}>
            <AppMark size={20} />
            <Text style={s.posterBrand}>Crease</Text>
            <Text style={s.posterMatch} numberOfLines={1}>
              {share.footer}
            </Text>
          </View>
        </View>
        <Button label={busy ? 'Making it…' : 'Share picture'} icon="share-social-outline" disabled={busy} onPress={send} />
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'relative' },
  card: { borderRadius: 28, overflow: 'hidden' },
  band: { position: 'absolute', top: -40, bottom: -40, right: 40, opacity: 0.16, transform: [{ skewX: '-12deg' }] },
  kicker: { position: 'absolute', top: 22, left: 0, right: 0, textAlign: 'center', fontFamily: POSTER, fontSize: 14, letterSpacing: 5 },
  potm: { position: 'absolute', top: 46, left: 0, right: 0, textAlign: 'center', fontFamily: POSTER, letterSpacing: 2 },
  first: { position: 'absolute', left: 14, fontFamily: HAND, color: '#FFFFFF', textShadowRadius: 10, textShadowOffset: { width: 0, height: 2 }, transform: [{ rotate: '-8deg' }], zIndex: 4, paddingRight: 24 },
  stage: { position: 'absolute', right: -6, bottom: 0, alignItems: 'center', justifyContent: 'flex-end', zIndex: 2 },
  portrait: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 3, boxShadow: '0px 16px 30px rgba(0,0,0,0.4)' } as object,
  initials: { fontFamily: POSTER, letterSpacing: 1 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 2 },
  stampAt: { position: 'absolute', zIndex: 3 },
  stamp: { borderWidth: 1.5, borderRadius: 7, padding: 2, boxShadow: '0px 6px 14px rgba(0,0,0,0.45)' } as object,
  stampInner: { borderWidth: 1, borderRadius: 5, paddingHorizontal: 7, paddingVertical: 2, alignItems: 'center' },
  stampValue: { fontFamily: POSTER, letterSpacing: 0.5 },
  stampLabel: { fontFamily: POSTER, fontSize: 7, letterSpacing: 1.6 },
  feats: { position: 'absolute', left: 18, gap: 6, zIndex: 3 },
  feat: { flexDirection: 'row', alignItems: 'stretch', alignSelf: 'flex-start', borderRadius: 6, overflow: 'hidden', transform: [{ skewX: '-10deg' }] },
  featNum: { paddingHorizontal: 10, justifyContent: 'center', minWidth: 44, alignItems: 'center' },
  featValue: { fontFamily: POSTER, color: '#FFFFFF' },
  featWord: { paddingHorizontal: 10, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.38)' },
  featLabel: { fontFamily: POSTER, letterSpacing: 1.4 },
  right: { position: 'absolute', right: 16, alignItems: 'flex-end', gap: 2, zIndex: 3, maxWidth: '52%' },
  side: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sideText: { fontFamily: POSTER, fontSize: 12, letterSpacing: 1.4, flexShrink: 1 },
  shareWrap: { position: 'absolute', top: 12, right: 12, zIndex: 5 },
  share: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  // Square and solid: this is the picture, so nothing round its edge may be see-through.
  poster: { backgroundColor: colors.bg, padding: space.md, gap: space.md },
  posterFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  posterBrand: { color: colors.text, fontSize: 15, ...font.heavy },
  posterMatch: { flex: 1, textAlign: 'right', color: colors.muted, fontSize: 12, ...font.semibold },
});
