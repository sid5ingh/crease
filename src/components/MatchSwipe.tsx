import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { matchState } from '../engine/engine.ts';
import type { Match } from '../engine/types.ts';
import { useMatches } from '../store/matches.tsx';
import { colors, font, radius, space } from '../theme.ts';
import { Icon } from './Icon.tsx';
import { tap } from './ui.tsx';

const native = Platform.OS !== 'web';
// Set just before swapping to a neighbour, so the new page slides in from the side the old one left by.
let entering: 'fromLeft' | 'fromRight' | null = null;

const labelOf = (m: Match) =>
  m.series ? `${m.series.name} ${m.series.number}` : new Date(m.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/**
 * Finished matches as pages, as Apple Sports pages through games: drag a scorecard sideways and it follows the finger,
 * the next match's name peeking in at the edge; let go past a third of the way (or flick) and the neighbour slides in.
 * Left is the newer match, right the older, as Photos goes. On a laptop the arrow keys do the same.
 */
export function useMatchSwipe(id: string, enabled: boolean) {
  const { matches } = useMatches();
  const { width } = useWindowDimensions();
  const order = useMemo(() => matches.filter((m) => matchState(m).result).sort((a, b) => a.createdAt - b.createdAt), [matches]);
  const at = order.findIndex((m) => m.id === id);
  const older = at > 0 ? order[at - 1] : undefined;
  const newer = at >= 0 ? order[at + 1] : undefined;
  const on = enabled && at >= 0 && Boolean(older || newer);

  const x = useRef(new Animated.Value(0)).current;
  const [peek, setPeek] = useState<'older' | 'newer' | null>(null);

  // A new page arriving from a swipe eases in from the side; one opened any other way just appears.
  useEffect(() => {
    if (!entering) return;
    x.setValue(entering === 'fromRight' ? width * 0.3 : -width * 0.3);
    entering = null;
    Animated.spring(x, { toValue: 0, useNativeDriver: native, speed: 16, bounciness: 0 }).start();
  }, [id, x, width]);

  const go = (to: 'older' | 'newer') => {
    const target = to === 'newer' ? newer : older;
    if (!target) return;
    tap('light');
    Animated.timing(x, { toValue: to === 'newer' ? -width : width, duration: 180, useNativeDriver: native }).start(() => {
      entering = to === 'newer' ? 'fromRight' : 'fromLeft';
      router.replace({ pathname: '/match/[id]/scorecard', params: { id: target.id } });
    });
  };
  const settle = () => {
    setPeek(null);
    Animated.spring(x, { toValue: 0, useNativeDriver: native, speed: 20, bounciness: 4 }).start();
  };

  // The latest values for the responder, which is made once.
  const live = useRef({ on, older, newer, width, go, settle });
  live.current = { on, older, newer, width, go, settle };
  const pan = useRef(
    PanResponder.create({
      // Only a clearly sideways drag: an up-and-down scroll, or a sideways strip of tabs inside, keeps the touch.
      onMoveShouldSetPanResponder: (_, g) => live.current.on && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
      onPanResponderMove: (_, g) => {
        const { older: o, newer: n } = live.current;
        const toward = g.dx < 0 ? n : o;
        // With nothing that way the page only gives a little, like the end of a list.
        x.setValue(toward ? g.dx : g.dx * 0.25);
        setPeek(toward ? (g.dx < 0 ? 'newer' : 'older') : null);
      },
      onPanResponderRelease: (_, g) => {
        const { width: w, older: o, newer: n, go: page, settle: back } = live.current;
        const far = Math.abs(g.dx) > w * 0.3 || (Math.abs(g.vx) > 0.5 && Math.abs(g.dx) > 40);
        if (far && (g.dx < 0 ? n : o)) {
          setPeek(null);
          page(g.dx < 0 ? 'newer' : 'older');
        } else back();
      },
      onPanResponderTerminate: () => live.current.settle(),
    }),
  ).current;

  // A laptop's arrow keys page too (not while typing in a field).
  useEffect(() => {
    if (Platform.OS !== 'web' || !on) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable="true"]');
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft') live.current.go('older');
      if (e.key === 'ArrowRight') live.current.go('newer');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [on]);

  const target = peek === 'newer' ? newer : peek === 'older' ? older : undefined;
  const hint: ReactNode = target ? (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.peek,
        peek === 'newer' ? { right: space.md } : { left: space.md },
        { opacity: x.interpolate({ inputRange: [-width * 0.3, -40, 0, 40, width * 0.3], outputRange: [1, 0, 0, 0, 1], extrapolate: 'clamp' }) },
      ]}
    >
      {peek === 'older' && <Icon name="chevron-back" size={16} color={colors.text} />}
      <View>
        <Text style={styles.peekKicker}>{peek === 'newer' ? 'Newer' : 'Older'}</Text>
        <Text style={styles.peekTitle} numberOfLines={1}>
          {labelOf(target)}
        </Text>
      </View>
      {peek === 'newer' && <Icon name="chevron-forward" size={16} color={colors.text} />}
    </Animated.View>
  ) : null;

  return { handlers: on ? pan.panHandlers : {}, slide: { flex: 1, transform: [{ translateX: x }] }, hint };
}

const styles = StyleSheet.create({
  peek: {
    position: 'absolute',
    top: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 200,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    boxShadow: '0px 6px 20px rgba(0,0,0,0.18)',
  },
  peekKicker: { color: colors.muted, fontSize: 11, ...font.semibold },
  peekTitle: { color: colors.text, fontSize: 15, ...font.bold },
});
