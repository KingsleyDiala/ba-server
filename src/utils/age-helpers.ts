/**
 * Age Helper Utilities
 * Functions for calculating age-related information
 */

/**
 * Calculate if a person is a minor based on their birthday
 * @param birthday - Birthday string in format "DD.MM.YYYY"
 * @returns true if person is under 18
 */
export function calculateIsMinor(birthday: string | null | undefined): boolean {
  if (!birthday) {
    return false;
  }

  // Parse German date format "DD.MM.YYYY"
  const parts = birthday.split(".");
  if (parts.length !== 3) {
    return false;
  }

  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1; // JS months are 0-indexed
  const year = parseInt(parts[2], 10);

  if (isNaN(day) || isNaN(month) || isNaN(year)) {
    return false;
  }

  const birthDate = new Date(year, month, day);
  const today = new Date();

  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  return age < 18;
}
