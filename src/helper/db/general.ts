import { customAlphabet } from "nanoid";

function generateUniqueNumericalID(length: number): number {
  let generate: () => string = customAlphabet("1234567890", length);
  const id = parseInt(generate(), 10);
  return id;
};

function generateUniqueAlphabeticalID(length: number): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const generateAlphabeticalID: () => string = customAlphabet(alphabet, length);
  const id = generateAlphabeticalID();
  return id;
};

function generateUniqueAlphanumericID(length: number): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const generateAlphanumericID: () => string = customAlphabet(alphabet, length);
  const id = generateAlphanumericID();
  return id;
};

export {
  generateUniqueAlphabeticalID,
  generateUniqueNumericalID,
  generateUniqueAlphanumericID,
};