import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { LOGO_PRESETS, presetLogoSvg, teamLookOf, type TeamLook } from '../engine/teamLooks.ts';
import { pickLogo } from '../store/files.ts';
import { useTeamLooks } from '../store/teamLooks.tsx';
import { useSetTeamLook } from '../store/sync.tsx';
import { colors, font, lookKit, radius, space } from '../theme.ts';
import { KitWall } from './Kit.tsx';
import { useLayout } from './layout.tsx';
import { Button, PressableScale, Sheet, type ToastTone } from './ui.tsx';

// A side's logo, changed on its page: one of the badges (each shown with the colours and wallpaper that come with it),
// or a picture of its own, whose colours are picked from it. The side's page, its players' pages and every crest follow,
// for everyone in the club on the live app.

export function TeamLogoSheet({ team, visible, onClose, notify }: { team: string; visible: boolean; onClose: () => void; notify: (text: string, tone?: ToastTone) => void }) {
  // Redraws when a look changes, here or from the club.
  useTeamLooks();
  const setLook = useSetTeamLook();
  const [busy, setBusy] = useState(false);
  const { height } = useLayout();
  const current = teamLookOf(team);
  const chosen = current && 'preset' in current.logo ? current.logo.preset : null;

  /** Saves it (for the whole club on the live app), closing on success and saying why on failure. */
  const save = async (look: TeamLook | null, done?: string) => {
    setBusy(true);
    try {
      await setLook(team, look);
      if (done) notify(done, 'success');
      onClose();
    } catch (e) {
      notify(e instanceof Error && e.message ? `Couldn’t save the logo. ${e.message}` : 'Couldn’t save the logo. Try again.', 'error');
    } finally {
      setBusy(false);
    }
  };
  const choose = (id: string, colors: [string, string]) => void save({ logo: { preset: id }, colors });
  const upload = async () => {
    let picked: Awaited<ReturnType<typeof pickLogo>>;
    try {
      picked = await pickLogo();
    } catch (e) {
      return notify(e instanceof Error ? e.message : 'Couldn’t open that picture.', 'error');
    }
    if (picked) await save({ logo: { image: picked.image }, colors: picked.colors }, 'Colours picked from your logo');
  };
  const original = () => void save(null);

  return (
    <Sheet visible={visible} onClose={onClose} title="Team logo">
      <View style={{ gap: space.lg, paddingBottom: space.md }}>
        <Text style={styles.note}>The side’s colours and pattern follow its logo, on its page and its players’ pages.</Text>
        {/* The logos scroll; uploading stays in reach under them. */}
        <ScrollView style={{ maxHeight: height * 0.52 }} contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
          {LOGO_PRESETS.map((p) => {
            const kit = lookKit(p.colors, p.id);
            return (
              <PressableScale
                key={p.id}
                scaleTo={0.94}
                disabled={busy}
                onPress={() => choose(p.id, p.colors)}
                accessibilityLabel={`${p.label} logo`}
                accessibilityState={{ selected: chosen === p.id }}
                wrapStyle={styles.cellWrap}
                style={styles.cell}
              >
                {/* The logo with the colours and wallpaper the page will wear with it. */}
                <View style={[styles.swatch, chosen === p.id && { borderColor: colors.accentInk }]}>
                  <LinearGradient colors={kit.base} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
                  <KitWall kit={kit} opacity={0.3} hold={1} gone={1} />
                  {/* In a view of its own, so it sits over the base and wallpaper rather than under them. */}
                  <View>
                    <SvgXml xml={presetLogoSvg(p.id, 46, `pick${p.id}`)!} width={46} height={46} />
                  </View>
                </View>
                <Text style={styles.label} numberOfLines={1}>
                  {p.label}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView>
        <Button label={busy ? 'Opening…' : 'Upload your own logo'} icon="image-outline" variant="ghost" disabled={busy || Platform.OS !== 'web'} onPress={upload} />
        {Platform.OS !== 'web' && <Text style={styles.note}>Upload a picture in the web app.</Text>}
        {current && (
          <PressableScale scaleTo={0.96} onPress={original} accessibilityLabel="Use the original logo" style={styles.reset}>
            <Text style={styles.resetText}>Use the original logo</Text>
          </PressableScale>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.muted, fontSize: 13, ...font.regular, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cellWrap: { width: '31.5%' },
  cell: { alignItems: 'center', gap: 6 },
  swatch: { alignSelf: 'stretch', height: 84, borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: 'transparent' },
  label: { color: colors.text, fontSize: 12, ...font.semibold },
  reset: { alignSelf: 'center', paddingVertical: space.sm, paddingHorizontal: space.md },
  resetText: { color: colors.muted, fontSize: 14, ...font.semibold },
});
