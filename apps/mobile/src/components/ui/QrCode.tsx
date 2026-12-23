import { memo, useMemo } from 'react';
import createQr from 'qrcode-generator';
import { View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { qrColors } from '@/theme';

/** Draws the code as one path, with rounded corner markers that scanners still read. */
function buildCode(value: string) {
  const code = createQr(0, 'M');
  code.addData(value, /^[0-9A-Z $%*+\-./:]+$/.test(value) ? 'Alphanumeric' : 'Byte');
  code.make();
  const count = code.getModuleCount();
  const inMarker = (row: number, col: number) => (row < 7 && col < 7) || (row < 7 && col >= count - 7) || (row >= count - 7 && col < 7);
  let path = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!code.isDark(row, col) || inMarker(row, col)) continue;
      let run = 1;
      while (col + run < count && code.isDark(row, col + run) && !inMarker(row, col + run)) run++;
      path += `M${col} ${row}h${run}v1h-${run}z`;
      col += run - 1;
    }
  }
  return { count, path };
}

function Marker({ x, y }: { x: number; y: number }) {
  return (
    <G>
      <Rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={1.7} fill="none" stroke={qrColors.ink} strokeWidth={1} />
      <Rect x={x + 2} y={y + 2} width={3} height={3} rx={0.85} fill={qrColors.ink} />
    </G>
  );
}

interface QrCodeProps {
  value: string;
  size: number;
  label?: string;
}

/** Place it on white with a margin of about four modules on each side. */
export const QrCode = memo(function QrCode({ value, size, label = 'Student QR code' }: QrCodeProps) {
  const { count, path } = useMemo(() => buildCode(value), [value]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} testID="qr-code" style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`0 0 ${count} ${count}`}>
        <Path d={path} fill={qrColors.ink} />
        <Marker x={0} y={0} />
        <Marker x={count - 7} y={0} />
        <Marker x={0} y={count - 7} />
      </Svg>
    </View>
  );
});
