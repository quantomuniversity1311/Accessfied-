import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { radius, textVariants, useAppTheme } from '@/theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { Touchable } from './Touchable';

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  error?: string;
  hint?: string;
  /** Adds the show and hide button. */
  password?: boolean;
  icon?: IconName;
  /** Keeps the label for screen readers only. */
  hideLabel?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

export function TextField({ label, error, hint, password = false, icon, hideLabel = false, ref, onFocus, onBlur, ...input }: TextFieldProps) {
  const { colors } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  const border = error ? colors.no : focused ? colors.primary : colors.outline;
  return (
    <View style={styles.field}>
      {hideLabel ? null : <AppText variant="supportStrong">{label}</AppText>}
      <View style={[styles.box, { backgroundColor: colors.surface, borderColor: border, borderWidth: error || focused ? 2 : 1.5, paddingRight: password ? 4 : 16 }]}>
        {icon ? <Icon name={icon} size={21} color="ink2" strokeWidth={2.1} /> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.ink3}
          selectionColor={colors.outline}
          autoCorrect={false}
          autoCapitalize="none"
          {...input}
          secureTextEntry={password && !shown}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[textVariants.input, styles.input, { color: colors.ink }]}
        />
        {password ? (
          <Touchable
            onPress={() => setShown((value) => !value)}
            accessibilityLabel={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            style={styles.eye}>
            <Icon name={shown ? 'eyeOff' : 'eye'} color="ink2" />
          </Touchable>
        ) : null}
      </View>
      {error ? (
        <View style={styles.error} accessibilityLiveRegion="polite">
          <Icon name="alert" size={16} color="no" strokeWidth={2} />
          <AppText variant="captionStrong" color="no" style={styles.errorText}>
            {error}
          </AppText>
        </View>
      ) : hint ? (
        <AppText variant="caption" color="ink2">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  box: { height: 54, borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16 },
  // The box draws the focus ring, so the browser outline on web would double it.
  input: { flex: 1, minWidth: 0, height: '100%', padding: 0, outlineWidth: 0 },
  eye: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  errorText: { flex: 1 },
});
