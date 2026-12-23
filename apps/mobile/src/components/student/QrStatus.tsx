import { StyleSheet, View } from 'react-native';
import { AppText, Icon, LoadingDots, Touchable, type IconName } from '@/components/ui';
import type { QrView } from '@/hooks/useQr';
import { light } from '@/theme';

/** Words for a code that can't be shown. Nothing that looks scannable is drawn in its place. */
export function qrProblem(view: QrView): { icon: IconName; title: string; body: string; canRetry: boolean } | null {
  switch (view.kind) {
    case 'ready':
    case 'loading':
      return null;
    case 'unavailable':
      return { icon: 'userX', title: 'No code for this account', body: 'Your account can’t use services right now. Contact the administration office.', canRetry: false };
    case 'expired':
      return { icon: 'timerOff', title: 'Code expired', body: 'Getting a new code…', canRetry: true };
    case 'error':
      return view.offline
        ? { icon: 'wifiOff', title: 'You’re offline', body: 'Your code needs a connection. It will appear once you’re back online.', canRetry: true }
        : { icon: 'warning', title: 'Code didn’t load', body: 'The server didn’t answer. Trying again…', canRetry: true };
  }
}

/**
 * Takes the place of the code, at the same size, while there is no valid one: loading, offline,
 * expired or not available for this account.
 */
export function QrStatus({ view, size, onRetry }: { view: QrView; size: number; onRetry: () => void }) {
  const problem = qrProblem(view);
  const small = size < 200;
  return (
    <View testID={`qr-${view.kind}`} accessible accessibilityLabel={problem ? `${problem.title}. ${problem.body}` : 'Loading your code'} style={[styles.box, { width: size, height: size }]}>
      {problem ? (
        <>
          <Icon name={problem.icon} size={small ? 26 : 34} color={light.ink2} strokeWidth={2} />
          <AppText variant={small ? 'supportStrong' : 'row'} color={light.ink} align="center">
            {problem.title}
          </AppText>
          {small ? null : (
            <AppText variant="support" color={light.ink2} align="center">
              {problem.body}
            </AppText>
          )}
          {problem.canRetry ? (
            <Touchable onPress={onRetry} accessibilityRole="button" style={styles.retry}>
              <AppText variant="supportStrong" color={light.ink} style={styles.link}>
                Try now
              </AppText>
            </Touchable>
          ) : null}
        </>
      ) : (
        <LoadingDots color={light.ink2} size={small ? 8 : 10} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12 },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  link: { textDecorationLine: 'underline' },
});
