import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { LOGO_PRESETS, presetLogoSvg, teamLookOf } from '../engine/teamLooks.ts';
import { pickLogo } from '../store/files.ts';
import { useTeamLooks } from '../store/teamLooks.tsx';
import { colors, font, radius, space } from '../theme.ts';
import { Button, PressableScale, Sheet, type ToastTone } from './ui.tsx';

// A side's logo, changed on its page: one of the badges, each in its own colours, or a picture of its own, whose
// colours are picked from it. Either way the side's theme follows: its page, its players' pages and every crest.

export function TeamLogoSheet({ team, visible, onClose, notify }: { team: string; visible: boolean; onClose: () => void; notify: (text: string, tone?: ToastTone) => void }) {
  const { setLook } = useTeamLooks();
  const [busy, setBusy] = useState(false);
  const current = teamLookOf(team);
  const chosen = current && 'preset' in current.logo ? current.logo.preset : null;

  const choose = (id: string, colors: [string, string]) => {
    if (!setLook(team, { logo: { preset: id }, colors })) return notify('Couldn’t save the logo. Try again.', 'error');
    onClose();
  };
  const upload = async () => {
    setBusy(true);
    try {
      const picked = await pickLogo();
      if (!picked) return;
      if (!setLook(team, { logo: { image: picked.image }, colors: picked.colors })) return notify('That picture is too big to keep. Try a smaller one.', 'error');
      notify('Colours picked from your logo', 'success');
      onClose();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Couldn’t open that picture.', 'error');
    } finally {
      setBusy(false);
    }
  };
  const original = () => {
    setLook(team, null);
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Team logo">
      <View style={{ gap: space.lg, paddingBottom: space.md }}>
        <Text style={styles.note}>The side’s colours follow the logo, on its page and its players’ pages.</Text>
        <View style={styles.grid}>
          {LOGO_PRESETS.map((p) => (
            <PressableScale
              key={p.id}
              scaleTo={0.92}
              onPress={() => choose(p.id, p.colors)}
              accessibilityLabel={`${p.label} badge`}
              accessibilityState={{ selected: chosen === p.id }}
              wrapStyle={styles.cellWrap}
              style={[styles.cell, chosen === p.id && { borderColor: colors.accentInk }]}
            >
              <SvgXml xml={presetLogoSvg(p.id, 52, `pick${p.id}`)!} width={52} height={52} />
              <Text style={styles.label} numberOfLines={1}>
                {p.label}
              </Text>
            </PressableScale>
          ))}
        </View>
        <Button label={busy ? 'Opening…' : 'Upload a picture'} icon="image-outline" variant="ghost" disabled={busy || Platform.OS !== 'web'} onPress={upload} />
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
  cellWrap: { width: '23%', flexGrow: 1 },
  cell: { alignItems: 'center', gap: 4, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: colors.surfaceHi, borderWidth: 2, borderColor: 'transparent' },
  label: { color: colors.text, fontSize: 12, ...font.semibold },
  reset: { alignSelf: 'center', paddingVertical: space.sm, paddingHorizontal: space.md },
  resetText: { color: colors.muted, fontSize: 14, ...font.semibold },
});
