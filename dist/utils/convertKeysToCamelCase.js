import { Decimal } from "@prisma/client/runtime/library.js";
export function convertKeysToCamelCase(obj) {
    if (obj === null || typeof obj !== "object") {
        return obj;
    }
    if (obj instanceof Date || obj instanceof Decimal) {
        return obj; // Return date and decimal values as-is
    }
    if (Array.isArray(obj)) {
        return obj.map(convertKeysToCamelCase);
    }
    return Object.keys(obj).reduce((acc, key) => {
        const camelCaseKey = key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
        const value = obj[key];
        acc[camelCaseKey] = convertKeysToCamelCase(value);
        return acc;
    }, {});
}
//# sourceMappingURL=convertKeysToCamelCase.js.map