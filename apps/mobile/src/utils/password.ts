/** The server's password rules (PasswordPolicy.java), checked as the person types. */
export interface PasswordCheck {
  longEnough: boolean;
  hasNumber: boolean;
  notId: boolean;
  matches: boolean;
}

export function checkPassword(password: string, repeat: string, loginId: string): PasswordCheck {
  return {
    longEnough: password.length >= 8 && password.length <= 128,
    // Java's Character.isDigit accepts any Unicode decimal digit.
    hasNumber: /\p{Nd}/u.test(password),
    notId: password.length > 0 && (loginId.trim() === '' || password.trim().toLowerCase() !== loginId.trim().toLowerCase()),
    matches: password.length > 0 && password === repeat,
  };
}

export const passwordReady = (check: PasswordCheck) => check.longEnough && check.hasNumber && check.notId && check.matches;
