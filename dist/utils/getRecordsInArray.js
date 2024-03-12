export function getRecordsInArray(ids, helperFunction) {
    // Check if 'ids' is provided and is an array
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        throw new Error("Missing IDs.");
    }
    // Get records
    const records = ids.map(async (id) => {
        const record = await helperFunction({ id: id });
        return record;
    });
    return records;
}
//# sourceMappingURL=getRecordsInArray.js.map