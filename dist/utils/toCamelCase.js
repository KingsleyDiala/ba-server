export function convertKeysToCamelCase(obj) {
  if (obj === null || obj === undefined) {
    return obj;
  }
  if (typeof obj !== "object") {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(convertKeysToCamelCase);
  }
  return Object.keys(obj).reduce((result, key) => {
    const camelCaseKey = key.replace(/([-_][a-z])/g, (group) =>
      group.toUpperCase().replace("-", "").replace("_", "")
    );
    result[camelCaseKey] = convertKeysToCamelCase(obj[key]);
    return result;
  }, {});
}
//# sourceMappingURL=convertKeysToCamelCase.js.map
