export const MIN_PASSWORD_LENGTH = 8;

export function findNewPasswordProblem(next: string, confirm: string): string | null {
  if (next.length < MIN_PASSWORD_LENGTH) return `New password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  if (next !== confirm) return "The new passwords do not match";
  return null;
}
