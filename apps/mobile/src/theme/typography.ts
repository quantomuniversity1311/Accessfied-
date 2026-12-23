import { RedHatDisplay_700Bold } from '@expo-google-fonts/red-hat-display/700Bold';
import { RedHatDisplay_800ExtraBold } from '@expo-google-fonts/red-hat-display/800ExtraBold';
import { RedHatMono_500Medium } from '@expo-google-fonts/red-hat-mono/500Medium';
import { RedHatMono_600SemiBold } from '@expo-google-fonts/red-hat-mono/600SemiBold';
import { RedHatText_400Regular } from '@expo-google-fonts/red-hat-text/400Regular';
import { RedHatText_500Medium } from '@expo-google-fonts/red-hat-text/500Medium';
import { RedHatText_600SemiBold } from '@expo-google-fonts/red-hat-text/600SemiBold';
import { RedHatText_700Bold } from '@expo-google-fonts/red-hat-text/700Bold';
import type { TextStyle } from 'react-native';

export const fontAssets = {
  RedHatDisplay_700Bold,
  RedHatDisplay_800ExtraBold,
  RedHatText_400Regular,
  RedHatText_500Medium,
  RedHatText_600SemiBold,
  RedHatText_700Bold,
  RedHatMono_500Medium,
  RedHatMono_600SemiBold,
};

type FontName = keyof typeof fontAssets;

const style = (fontFamily: FontName, fontSize: number, lineHeight: number, letterSpacing = 0): TextStyle => ({ fontFamily, fontSize, lineHeight, letterSpacing });

/** Red Hat Display for headings, Red Hat Text for reading, Red Hat Mono for IDs. */
export const textVariants = {
  verdict: style('RedHatDisplay_800ExtraBold', 42, 46, -0.9),
  hero: style('RedHatDisplay_800ExtraBold', 36, 41, -0.6),
  figure: style('RedHatDisplay_800ExtraBold', 34, 40, -0.5),
  session: style('RedHatDisplay_800ExtraBold', 32, 37, -0.5),
  title: style('RedHatDisplay_800ExtraBold', 28, 34, -0.4),
  person: style('RedHatDisplay_800ExtraBold', 26, 31, -0.4),
  message: style('RedHatDisplay_800ExtraBold', 22, 28, -0.2),
  name: style('RedHatDisplay_800ExtraBold', 20, 26, -0.2),
  section: style('RedHatDisplay_700Bold', 18, 24),
  button: style('RedHatDisplay_700Bold', 17, 24),
  tile: style('RedHatDisplay_700Bold', 16, 22),
  reason: style('RedHatText_700Bold', 18, 24),
  fact: style('RedHatText_700Bold', 17, 23),
  input: style('RedHatText_500Medium', 16, 22),
  body: style('RedHatText_400Regular', 16, 24),
  row: style('RedHatText_600SemiBold', 16, 21),
  rowSmall: style('RedHatText_600SemiBold', 15, 20),
  support: style('RedHatText_400Regular', 14, 20),
  supportStrong: style('RedHatText_600SemiBold', 14, 20),
  caption: style('RedHatText_400Regular', 13, 18),
  captionStrong: style('RedHatText_600SemiBold', 13, 18),
  tab: style('RedHatText_500Medium', 12, 16),
  tabActive: style('RedHatText_700Bold', 12, 16),
  id: style('RedHatMono_500Medium', 14, 20),
  idLarge: style('RedHatMono_500Medium', 16, 23),
  idVerdict: style('RedHatMono_600SemiBold', 18, 25),
} as const;

export type TextVariant = keyof typeof textVariants;
