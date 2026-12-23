import { createContext, use, useMemo, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';
import { usePreferences } from '@/store/preferences';
import { dark, light, type Colors } from './tokens';

export * from './tokens';
export * from './typography';

interface Theme {
  colors: Colors;
  isDark: boolean;
}

const ThemeContext = createContext<Theme>({ colors: light, isDark: false });

export function AppThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  const choice = usePreferences((state) => state.theme);
  const isDark = choice === 'system' ? system === 'dark' : choice === 'dark';
  const theme = useMemo(() => ({ colors: isDark ? dark : light, isDark }), [isDark]);
  return <ThemeContext value={theme}>{children}</ThemeContext>;
}

export const useAppTheme = (): Theme => use(ThemeContext);

/**
 * Builds a style sheet once per theme:
 *   const styles = useStyles(createStyles);
 *   const createStyles = (c: Colors) => StyleSheet.create({ ... });
 */
export function useStyles<T>(create: (colors: Colors) => T): T {
  const { colors } = useAppTheme();
  return useMemo(() => create(colors), [colors, create]);
}
