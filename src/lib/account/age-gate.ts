// Applies to every registration as of Prompt B3 (docs/guides/
// fgrapher-danh-gia-va-prompt-sua-doi.md) — was MODEL-only before.
const MIN_REGISTRATION_AGE = 18;

function calculateAge(dateOfBirth: Date, at: Date = new Date()): number {
  let age = at.getFullYear() - dateOfBirth.getFullYear();
  const monthDiff = at.getMonth() - dateOfBirth.getMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && at.getDate() < dateOfBirth.getDate())
  ) {
    age--;
  }
  return age;
}

export function isAtLeast18(dateOfBirth: Date): boolean {
  return calculateAge(dateOfBirth) >= MIN_REGISTRATION_AGE;
}

// Nobody signing up was born in 1850. A year like that is a typo (or a
// way round the age gate), and it would sit in the age-range label as
// "45+" forever. Older than this is refused as an implausible date.
export const MAX_PLAUSIBLE_AGE = 120;

export function isPlausibleBirthDate(dateOfBirth: Date): boolean {
  const age = calculateAge(dateOfBirth);
  return Number.isFinite(age) && age <= MAX_PLAUSIBLE_AGE;
}

// Buckets an exact age into a public-facing range — profile pages must
// never display dateOfBirth or a computed exact age directly, only this.
export function getAgeRangeLabel(dateOfBirth: Date): string {
  const age = calculateAge(dateOfBirth);
  if (age < 25) return "18–24";
  if (age < 35) return "25–34";
  if (age < 45) return "35–44";
  return "45+";
}
