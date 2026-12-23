import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAX_CONTENT_WIDTH, useAppTheme } from '@/theme';
import { AppText } from './AppText';
import { IconButton } from './IconButton';

interface FormScreenProps {
  title: string;
  intro: string;
  /** Leave out on a screen that can't be left, such as a required password change. */
  onBack?: () => void;
  children: ReactNode;
  /** Pinned to the bottom when there is room. */
  footer?: ReactNode;
}

/** Page for one short form. Fields stay above the keyboard on both platforms. */
export function FormScreen({ title, intro, onBack, children, footer }: FormScreenProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.fill, { backgroundColor: colors.bg }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.page, { paddingTop: insets.top + 4, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.back}>{onBack ? <IconButton icon="back" label="Back" plain onPress={onBack} /> : null}</View>
        <View style={styles.head}>
          <AppText variant="session" accessibilityRole="header">
            {title}
          </AppText>
          <AppText color="ink2">{intro}</AppText>
        </View>
        <View style={styles.form}>{children}</View>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexGrow: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: 24 },
  back: { marginLeft: -12, minHeight: 48 },
  head: { gap: 10, marginTop: 14, marginBottom: 28 },
  form: { gap: 20 },
  footer: { flexGrow: 1, justifyContent: 'flex-end', paddingTop: 32 },
});
