import { Image } from 'react-native';

const ICON = require('../../assets/brand/crease-icon-256.png');

/** The app icon itself, shown in the app: the same picture as on the phone's home screen, its corners rounded to match. */
export function AppMark({ size = 32 }: { size?: number }) {
  return <Image source={ICON} style={{ width: size, height: size, borderRadius: size * 0.225 }} accessibilityLabel="Crease" />;
}
