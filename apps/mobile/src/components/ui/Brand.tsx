import Svg, { Rect } from 'react-native-svg';
import type { StyleProp, ViewStyle } from 'react-native';

/**
 * App mark: a QR corner marker with a tail, so it reads as a Q.
 * This is the app's own symbol. To show the official university logo instead, swap the
 * body of BrandMark for <Image source={require('@assets/images/university-logo.png')} />.
 */
export function BrandMark({ size, ink, tail, background }: { size: number; ink: string; tail: string; background: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <Rect x={8} y={8} width={42} height={42} rx={12} fill="none" stroke={ink} strokeWidth={8} />
      <Rect x={21} y={21} width={16} height={16} rx={4.5} fill={ink} />
      <Rect x={41} y={41} width={17} height={17} rx={5} fill={tail} stroke={background} strokeWidth={4} />
    </Svg>
  );
}

/** The same mark, oversized and cropped, as a quiet field on navy. */
export function MarkField({ size, color, style }: { size: number; color: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" style={[{ position: 'absolute' }, style]} aria-hidden>
      <Rect x={8} y={8} width={42} height={42} rx={12} fill="none" stroke={color} strokeWidth={8} />
      <Rect x={21} y={21} width={16} height={16} rx={4.5} fill={color} />
    </Svg>
  );
}
