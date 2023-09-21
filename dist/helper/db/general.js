import { customAlphabet } from "nanoid";
function generateUniqueNumericalID(length) {
    let generate = customAlphabet("1234567890", length);
    const id = parseInt(generate(), 10);
    return id;
}
;
function generateUniqueAlphabeticalID(length) {
    const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const generateAlphabeticalID = customAlphabet(alphabet, length);
    const id = generateAlphabeticalID();
    return id;
}
;
function generateUniqueAlphanumericID(length) {
    const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const generateAlphanumericID = customAlphabet(alphabet, length);
    const id = generateAlphanumericID();
    return id;
}
;
export { generateUniqueAlphabeticalID, generateUniqueNumericalID, generateUniqueAlphanumericID, };
//# sourceMappingURL=general.js.map