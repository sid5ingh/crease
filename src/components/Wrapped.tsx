import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { LinearGradient } from 'expo-linear-gradient';
import { wrapped, type Wrapped } from '../engine/moments.ts';
import type { Match } from '../engine/types.ts';
import { shareImage } from '../store/files.ts';
import { font } from '../theme.ts';
import { AppMark } from './AppMark.tsx';
import { Icon, type IconName } from './Icon.tsx';
import { Motif } from './Motif.tsx';
import { Rise } from './motion.tsx';
import { Button, PressableScale, Sheet, type ToastTone } from './ui.tsx';

// The season as one tall poster for the group chat, in the share card's palette: the totals big, then the season's
// best in tiles, each a name and one number.

const C = { bg: '#0B1A10', text: '#F4F1E6', muted: 'rgba(244,241,230,0.62)', brass: '#DDB66E', line: 'rgba(244,241,230,0.14)' };
const first = (name: string) => name.split(' ')[0];

function Poster({ w, label }: { w: Wrapped; label: string }) {
  const tiles: { icon: IconName; kicker: string; name: string; value: string }[] = [
    w.topRuns && { icon: 'cricket' as IconName, kicker: 'MOST RUNS', name: w.topRuns.name, value: String(w.topRuns.count) },
    w.topWickets && { icon: 'baseball' as IconName, kicker: 'MOST WICKETS', name: w.topWickets.name, value: String(w.topWickets.count) },
    w.highScore && { icon: 'flame' as IconName, kicker: 'TOP SCORE', name: w.highScore.name, value: `${w.highScore.runs}${w.highScore.notOut ? '*' : ''}` },
    w.bestBowling && { icon: 'trophy' as IconName, kicker: 'BEST BOWLING', name: w.bestBowling.name, value: `${w.bestBowling.wickets}/${w.bestBowling.runs}` },
    w.fastestFifty && { icon: 'timer' as IconName, kicker: 'FASTEST 50', name: w.fastestFifty.name, value: `${w.fastestFifty.balls}b` },
    w.mostSixes && { icon: 'rocket' as IconName, kicker: 'MOST SIXES', name: w.mostSixes.name, value: String(w.mostSixes.count) },
    w.bestOver && { icon: 'flash' as IconName, kicker: 'BIGGEST OVER', name: w.bestOver.name, value: String(w.bestOver.runs) },
    w.mostMoM && { icon: 'star' as IconName, kicker: 'MOST MOTM', name: w.mostMoM.name, value: `${w.mostMoM.count}×` },
  ].filter(Boolean) as { icon: IconName; kicker: string; name: string; value: string }[];
  return (
    <View style={styles.card}>
      <LinearGradient colors={['#17402B', '#0D2418', '#07120C']} style={StyleSheet.absoluteFill} />
      <Motif kind="rays" color={C.brass} opacity={0.05} />
      <View style={styles.top}>
        <AppMark size={22} />
        <Text style={styles.brand}>CREASE</Text>
      </View>
      <Text style={styles.kicker}>{label.toUpperCase()}</Text>
      <Text style={styles.title}>Wrapped</Text>
      <Text style={styles.big}>{w.runs.toLocaleString()}</Text>
      <Text style={styles.bigLine}>
        runs · {w.matches} matches · {w.wickets} wickets · {w.sixes} sixes
      </Text>
      <View style={styles.grid}>
        {tiles.slice(0, 8).map((t) => (
          <View key={t.kicker} style={styles.tile}>
            <View style={styles.tileHead}>
              <Icon name={t.icon} size={11} color={C.brass} />
              <Text style={styles.tileKicker} numberOfLines={1}>
                {t.kicker}
              </Text>
            </View>
            <Text style={styles.tileValue}>{t.value}</Text>
            <Text style={styles.tileName} numberOfLines={1}>
              {first(t.name)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** A banner that opens the season's poster, ready to share. */
export function WrappedEntry({ matches, label, notify }: { matches: Match[]; label: string; notify: (text: string, tone?: ToastTone) => void }) {
  const [open, setOpen] = useState(false);
  const w = useMemo(() => wrapped(matches), [matches]);
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  if (!w.matches) return null;
  const share = async () => {
    if (!ref.current) return;
    setBusy(true);
    try {
      const uri = await captureRef(ref, { format: 'png', quality: 1, result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile' });
      const result = await shareImage(uri, `crease-wrapped-${label.replace(/\s+/g, '-').toLowerCase()}.png`);
      if (result === 'downloaded') notify('Picture saved to your downloads');
      setOpen(false);
    } catch {
      notify('Couldn’t make the picture. Try again.', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PressableScale scaleTo={0.98} onPress={() => setOpen(true)} accessibilityLabel={`${label} wrapped: the season in one picture`}>
        <LinearGradient colors={['#17402B', '#07120C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.entry}>
          <Motif kind="rays" color={C.brass} opacity={0.06} />
          <View style={{ flex: 1 }}>
            <Text style={styles.entryKicker}>{label.toUpperCase()}</Text>
            <Text style={styles.entryTitle}>Wrapped</Text>
            <Text style={styles.entryLine}>The season in one picture, for the group</Text>
          </View>
          <View style={styles.entryGo}>
            <Icon name="share-social-outline" size={18} color={C.bg} />
          </View>
        </LinearGradient>
      </PressableScale>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Wrapped">
        <View style={{ alignItems: 'center', gap: 16, paddingBottom: 12 }}>
          <Rise>
            <View style={styles.frame}>
              <View ref={ref} collapsable={false}>
                <Poster w={w} label={label} />
              </View>
            </View>
          </Rise>
          <View style={{ alignSelf: 'stretch' }}>
            <Button label={busy ? 'Making it…' : 'Share picture'} icon="share-social-outline" disabled={busy} onPress={share} />
          </View>
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  entry: { borderRadius: 24, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 12, overflow: 'hidden' },
  entryKicker: { color: C.brass, ...font.heavy, fontSize: 11, letterSpacing: 1.4 },
  entryTitle: { ...font.posterBlack, fontSize: 30, lineHeight: 34, color: C.text },
  entryLine: { color: C.muted, ...font.semibold, fontSize: 13 },
  entryGo: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.brass },
  frame: { borderRadius: 22, padding: 4, backgroundColor: 'rgba(221,182,110,0.35)', boxShadow: '0px 18px 40px rgba(0,0,0,0.35)' },
  card: { width: 320, height: 590, borderRadius: 18, padding: 20, paddingBottom: 22, overflow: 'hidden', backgroundColor: C.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { ...font.posterBlack, fontSize: 15, letterSpacing: 2.5, color: C.text },
  kicker: { color: C.brass, ...font.heavy, fontSize: 12, letterSpacing: 2, marginTop: 22 },
  title: { ...font.posterBlack, fontSize: 44, lineHeight: 48, color: C.text },
  big: { ...font.posterBlack, fontSize: 64, lineHeight: 68, color: C.brass, marginTop: 8, fontVariant: ['tabular-nums'] },
  bigLine: { color: C.muted, ...font.bold, fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 'auto' },
  tile: { width: 136, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 11, borderWidth: 1, borderColor: C.line, backgroundColor: 'rgba(0,0,0,0.28)' },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  tileKicker: { color: C.muted, ...font.heavy, fontSize: 9, letterSpacing: 1 },
  tileValue: { ...font.posterBlack, fontSize: 24, lineHeight: 28, color: C.text, marginTop: 2, fontVariant: ['tabular-nums'] },
  tileName: { color: C.text, ...font.bold, fontSize: 12 },
});

