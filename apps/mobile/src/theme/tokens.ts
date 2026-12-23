import type { ServiceIcon } from '@/types';

/** Colour, space and shape. The Design canvas uses the same values. */
export const light = {
  bg: '#F5F6F8',
  surface: '#FFFFFF',
  sunken: '#ECEFF4',
  line: '#E2E6ED',
  lineStrong: '#C5CDDA',
  /** Inputs and switches: 3:1 against the surface. */
  outline: '#7F8CA3',

  ink: '#0E1C36',
  ink2: '#4A5872',
  ink3: '#5C6880',

  primary: '#10254A',
  onPrimary: '#FFFFFF',
  tint: '#E8EDF6',
  onTint: '#10254A',
  segment: '#FFFFFF',
  skeleton: '#E1E6EE',

  /** The digital ID card. Navy in both themes. */
  pass: '#10254A',
  passMid: '#1C2F68',
  passEnd: '#43215F',
  passLive: '#FF5C9E',
  passLine: '#2C4470',
  passOutline: '#6A80AC',
  passInk: '#FFFFFF',
  passInk2: '#B9C6DE',

  /** Quantum magenta: only for what is live right now. */
  live: '#E71F78',
  countdownOff: '#DDE3EC',

  ok: '#0E7443',
  okTint: '#E5F5EC',
  okMark: '#1B9A5B',
  no: '#B0211A',
  noTint: '#FCEBE9',
  noMark: '#B0211A',
  warn: '#855000',
  warnTint: '#FFF0D2',
  onMark: '#FFFFFF',

  stripUsed: '#7F92B4',
  stripNext: '#E8EDF6',
  stripNextLine: '#9FB0CD',
};

export type Colors = typeof light;
export type ColorName = keyof Colors;

export const dark: Colors = {
  bg: '#0A111E',
  surface: '#141E31',
  sunken: '#0F1828',
  line: '#263249',
  lineStrong: '#41506D',
  outline: '#66758F',

  ink: '#EEF2F9',
  ink2: '#AEB9CE',
  ink3: '#93A0B8',

  primary: '#DEE7F6',
  onPrimary: '#0E1C36',
  tint: '#22304A',
  onTint: '#DEE7F6',
  segment: '#34445F',
  skeleton: '#1D2940',

  pass: '#152C58',
  passMid: '#23397A',
  passEnd: '#4F2A70',
  passLive: '#FF6BA7',
  passLine: '#36528A',
  passOutline: '#7389B4',
  passInk: '#FFFFFF',
  passInk2: '#BECBE3',

  live: '#FF5C9E',
  countdownOff: '#34445F',

  ok: '#5FD39A',
  okTint: '#12302A',
  okMark: '#3CC181',
  no: '#FF9A90',
  noTint: '#38202A',
  noMark: '#FF7F73',
  warn: '#F6C15C',
  warnTint: '#3A2B0F',
  onMark: '#0E1C36',

  stripUsed: '#6B7FA8',
  stripNext: '#22304A',
  stripNextLine: '#5A6E96',
};

/** Each kind of service has its own colour, so people find theirs by shape and hue. Always beside its name. */
export const serviceAccents: Record<ServiceIcon, { light: Accent; dark: Accent }> = {
  utensils: { light: { ink: '#A8440B', tint: '#FFECDF' }, dark: { ink: '#FFB68A', tint: '#3A2518' } },
  bus: { light: { ink: '#1C58B8', tint: '#E1ECFF' }, dark: { ink: '#97C0FF', tint: '#172D52' } },
  parking: { light: { ink: '#5A3BC2', tint: '#ECE7FF' }, dark: { ink: '#C3B2FF', tint: '#2B2352' } },
  building: { light: { ink: '#0B6765', tint: '#DBF3F1' }, dark: { ink: '#82DBD5', tint: '#103534' } },
  door: { light: { ink: '#0B6765', tint: '#DBF3F1' }, dark: { ink: '#82DBD5', tint: '#103534' } },
};

interface Accent {
  ink: string;
  tint: string;
}

/** Lifts cards a little off the page. Borders still carry the edge in dark mode. */
export const softShadow = { boxShadow: '0 6px 18px rgba(14, 28, 54, 0.06)' } as const;
export const floatShadow = { boxShadow: '0 10px 30px rgba(14, 28, 54, 0.18)' } as const;

/** Full-screen verdicts. The same in both themes, so staff learn one signal. */
export const verdictColors = {
  granted: { bg: '#0E7443', ink: '#FFFFFF', deep: '#0A5A34', button: '#FFFFFF', onButton: '#0E1C36' },
  denied: { bg: '#A31D17', ink: '#FFFFFF', deep: '#75110D', button: '#FFFFFF', onButton: '#0E1C36' },
  unknown: { bg: '#F4B63F', ink: '#2A1B00', deep: '#FFD98C', button: '#2A1B00', onButton: '#FFFFFF' },
} as const;

/** The scanner is always dark: it sits over a camera picture. */
export const scannerColors = {
  bg: '#060D1A',
  panel: '#131D30',
  line: '#2A3650',
  ink: '#FFFFFF',
  ink2: '#B7C2D6',
  control: 'rgba(255, 255, 255, 0.14)',
  scrim: 'rgba(6, 13, 26, 0.86)',
  tile: '#22304A',
  live: '#E71F78',
} as const;

/** QR codes stay dark on white in every theme, or scanners struggle. */
export const qrColors = { ink: '#0B1730', paper: '#FFFFFF' } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, gutter: 20, xl: 26 } as const;
export const radius = { control: 14, button: 16, card: 22, pass: 30 } as const;

/** Phones use the full width; tablets keep a readable column. */
export const MAX_CONTENT_WIDTH = 560;
