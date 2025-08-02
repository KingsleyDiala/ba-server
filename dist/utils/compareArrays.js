export function compareArrays(original, newArray) {
    // Convert arrays to Sets for efficient comparison
    const originalSet = new Set(original);
    const newSet = new Set(newArray);
    // Find added items (in newArray but not in original)
    const added = [...newSet].filter((item) => !originalSet.has(item));
    // Find removed items (in original but not in newArray)
    const removed = [...originalSet].filter((item) => !newSet.has(item));
    // Find unchanged items (in both arrays)
    const unchanged = [...originalSet].filter((item) => newSet.has(item));
    return {
        added,
        removed,
        unchanged,
    };
}
//# sourceMappingURL=compareArrays.js.map