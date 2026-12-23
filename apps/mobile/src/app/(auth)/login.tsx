import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Banner, BrandMark, Button, Enter, PassSurface, TextField, Touchable } from '@/components/ui';
import { ApiError } from '@quantum-access/api-client';
import { useAuthStore, WrongAppError } from '@/store/auth';
import { light, MAX_CONTENT_WIDTH, useAppTheme } from '@/theme';

interface Problems {
  identifier?: string;
  password?: string;
  form?: string;
}

export default function Login() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const signIn = useAuthStore((state) => state.signIn);
  const notice = useAuthStore((state) => state.notice);
  const clearNotice = useAuthStore((state) => state.clearNotice);
  const passwordInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [problems, setProblems] = useState<Problems>({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    const missing: Problems = {
      identifier: identifier.trim() ? undefined : 'Enter your student or staff ID.',
      password: password ? undefined : 'Enter your password.',
    };
    setProblems(missing);
    clearNotice();
    if (missing.identifier || missing.password) return;
    setBusy(true);
    try {
      await signIn(identifier, password);
    } catch (error) {
      setPassword('');
      if (error instanceof WrongAppError) setProblems({ form: error.message });
      else if (error instanceof ApiError && error.code === 'INVALID_CREDENTIALS') {
        // The same words for a wrong ID, a wrong password or an inactive account.
        setProblems({ password: 'That ID and password don’t match an active account.' });
      } else if (error instanceof ApiError && error.status === 429) setProblems({ form: error.message });
      else setProblems({ form: error instanceof ApiError && error.status === 0 ? 'You’re offline. Connect, then log in.' : 'The server didn’t answer. Try again.' });
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.fill, { backgroundColor: colors.bg }]}>
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.page} bounces={false}>
        {/* The mark starts to the right of the university name at every width. */}
        <PassSurface style={[styles.header, { minHeight: insets.top + (height < 720 ? 210 : 290) }]} mark={{ size: 430, style: { left: Math.max(206, width - 178), top: -128 } }}>
          <View style={styles.headerInner}>
            <View style={styles.brand}>
              <BrandMark size={34} ink="#FFFFFF" tail={light.live} background={colors.pass} />
              <AppText variant="button" color="passInk">
                Quantum University
              </AppText>
            </View>
            <AppText variant="hero" color="passInk" accessibilityRole="header">
              Log in
            </AppText>
            <AppText color="passInk2" style={styles.line}>
              One QR code for every campus service.
            </AppText>
          </View>
        </PassSurface>

        <View style={[styles.sheet, { backgroundColor: colors.bg }]}>
          <Enter>
            <View style={styles.form}>
              {problems.form ? <Banner icon="alert" text={problems.form} /> : notice ? <Banner icon="lock" text={notice} /> : null}
              <TextField
                label="Student or staff ID"
                value={identifier}
                onChangeText={setIdentifier}
                error={problems.identifier}
                autoComplete="username"
                autoCapitalize="characters"
                autoCorrect={false}
                textContentType="username"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => passwordInput.current?.focus()}
              />
              <TextField ref={passwordInput} label="Password" password value={password} onChangeText={setPassword} error={problems.password} autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => void submit()} />
              <Touchable accessibilityRole="link" onPress={() => router.push('/forgot-password')} style={styles.forgot}>
                <AppText variant="rowSmall" style={[styles.link, { textDecorationColor: colors.outline }]}>
                  Forgot password?
                </AppText>
              </Touchable>
              <Button label="Log in" onPress={() => void submit()} loading={busy} />
            </View>
          </Enter>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexGrow: 1 },
  header: { overflow: 'hidden', justifyContent: 'flex-end', paddingBottom: 56 },
  line: { marginTop: -12 },
  // Slides up over the art like a card.
  sheet: { flexGrow: 1, marginTop: -30, borderTopLeftRadius: 30, borderTopRightRadius: 30 },
  headerInner: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: 24, gap: 18 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  form: { flexGrow: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', gap: 20, paddingHorizontal: 24, paddingTop: 32, paddingBottom: 28 },
  forgot: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', marginVertical: -8 },
  link: { textDecorationLine: 'underline' },
});
