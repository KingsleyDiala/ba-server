import { customAlphabet } from "nanoid";
import { format } from "date-fns";
function generateUniqueNumericalID(length) {
    let generate = customAlphabet("1234567890", length);
    const id = generate();
    return id;
}
function generateUniqueAlphabeticalID(length) {
    const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const generateAlphabeticalID = customAlphabet(alphabet, length);
    const id = generateAlphabeticalID();
    return id;
}
function generateUniqueAlphanumericID(length) {
    const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const generateAlphanumericID = customAlphabet(alphabet, length);
    const id = generateAlphanumericID();
    return id;
}
function getFormattedDate(date) {
    return format(new Date(date), "yyyy-MM-dd");
}
export { generateUniqueAlphabeticalID, generateUniqueNumericalID, generateUniqueAlphanumericID, getFormattedDate, };
//# sourceMappingURL=auxFunctions.js.map