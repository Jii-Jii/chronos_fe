/**
 * What a new password needs. The server checks the same rules (`passwordSchema` in chronos_be); signing in with
 * an older, simpler password still works.
 */
export const passwordRules: { label: string; met: (password: string) => boolean }[] = [
  { label: 'At least 8 characters', met: password => password.length >= 8 },
  { label: 'Uppercase and lowercase letters', met: password => /[a-z]/.test(password) && /[A-Z]/.test(password) },
  { label: 'A number', met: password => /\d/.test(password) },
  // Any punctuation mark on an English keyboard.
  { label: 'A symbol, such as ! @ #', met: password => /[!-/:-@[-`{-~]/.test(password) },
];
