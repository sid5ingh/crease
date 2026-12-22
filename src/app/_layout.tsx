import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Appearance, AppState, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '../components/ErrorBoundary.tsx';
import { MatchesProvider, useMatches } from '../store/matches.tsx';
import { PrefsProvider, reloadApp } from '../store/prefs.ts';
import { SquadProvider } from '../store/squad.ts';
import { TeamLooksProvider } from '../store/teamLooks.tsx';
import { SyncProvider } from '../store/sync.tsx';
import { colors, followsPhone, isDay, startupScheme } from '../theme.ts';

/**
 * Light or dark follows the phone. Every screen's colours are fixed when the app starts (that keeps scrolling and
 * scoring fast), so when the phone's setting has changed the app reloads itself: a blink, with every match still there.
 * It waits until the app is in front, because iOS briefly flips the appearance of apps in the background while it
 * takes their snapshots for the app switcher.
 */
function useFollowAppearance() {
  useEffect(() => {
    if (!followsPhone) return;
    const check = () => {
      const now = Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
      if (now !== startupScheme && AppState.currentState === 'active') reloadApp();
    };
    const a = Appearance.addChangeListener(check);
    const b = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
}

/**
 * On the web the page opens on its own launch screen (index.html): the wicket peeks up from the bottom-left of a green
 * screen, looks about, and the screen closes round it into the icon. Once that has played and the matches have loaded
 * (or after a few seconds whatever happens), it hands over: the icon flies into its place as the mark in the page's
 * header while the green dissolves into the page beneath. With no mark on screen to land on, the icon lifts and fades.
 */
declare global {
  interface Window {
    __creaseIntro?: Promise<void>;
  }
}

function LaunchScreen() {
  const { ready } = useMatches();
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const boot = document.getElementById('boot');
    if (!boot) return;
    let live = true;
    const hide = () => {
      if (!live || boot.classList.contains('gone')) return;
      const tile = boot.querySelector<HTMLElement>('.boot-stage');
      const shade = boot.querySelector<HTMLElement>('.boot-shade');
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // The header's mark: the app's own icon, on screen near the top.
      const mark = [...document.querySelectorAll<HTMLElement>('[aria-label="Crease"]')]
        .map((el) => el.getBoundingClientRect())
        .find((r) => r.width > 0 && r.width <= 64 && r.top >= 0 && r.top < 200);
      if (tile && !still) {
        const from = tile.getBoundingClientRect();
        tile.style.transition = 'transform 0.75s cubic-bezier(0.65, 0, 0.25, 1), opacity 0.3s ease 0.5s, box-shadow 0.5s ease';
        tile.style.transform = mark
          ? `translate(${mark.left + mark.width / 2 - (from.left + from.width / 2)}px, ${mark.top + mark.height / 2 - (from.top + from.height / 2)}px) scale(${mark.width / from.width})`
          : 'translateY(-24px) scale(1.12)';
        if (shade) shade.style.opacity = '0';
        if (mark) setTimeout(() => (tile.style.opacity = '0'), 700);
        else tile.style.opacity = '0';
      }
      boot.classList.add('gone');
      setTimeout(() => boot.remove(), still ? 400 : 950);
    };
    if (!ready) {
      const late = setTimeout(hide, 6000);
      return () => {
        live = false;
        clearTimeout(late);
      };
    }
    // The story plays to its end first; then two frames, so the page has painted under it before it hands over.
    (window.__creaseIntro ?? Promise.resolve()).then(() => requestAnimationFrame(() => requestAnimationFrame(hide)));
    return () => {
      live = false;
    };
  }, [ready]);
  return null;
}

export default function RootLayout() {
  useFollowAppearance();
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
      <PrefsProvider>
      <SquadProvider>
      <TeamLooksProvider>
      <MatchesProvider>
      <LaunchScreen />
      <SyncProvider>
        <StatusBar style={isDay ? 'dark' : 'light'} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
            animation: 'slide_from_right',
          }}
        />
      </SyncProvider>
      </MatchesProvider>
      </TeamLooksProvider>
      </SquadProvider>
      </PrefsProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
