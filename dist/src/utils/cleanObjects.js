export function cleanObject(object) {
    return Object.fromEntries(Object.entries(object).filter(([_, value]) => value != null && value !== ""));
}
//# sourceMappingURL=cleanObjects.js.map