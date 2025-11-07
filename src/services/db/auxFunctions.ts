import { customAlphabet } from "nanoid";
import { format } from "date-fns";

function generateUniqueNumericalID(length: number): string {
  const generate: () => string = customAlphabet("1234567890", length);
  const id = generate();
  return id;
}

function generateUniqueAlphabeticalID(length: number): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const generateAlphabeticalID: () => string = customAlphabet(alphabet, length);
  const id = generateAlphabeticalID();
  return id;
}

function generateUniqueAlphanumericID(length: number): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const generateAlphanumericID: () => string = customAlphabet(alphabet, length);
  const id = generateAlphanumericID();
  return id;
}

function getFormattedDate(date: string | Date): string {
  return format(new Date(date), "yyyy-MM-dd");
}

export {
  generateUniqueAlphabeticalID,
  generateUniqueNumericalID,
  generateUniqueAlphanumericID,
  getFormattedDate,
};
