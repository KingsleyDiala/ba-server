import { format as formatDateFns } from "date-fns";
import { de } from "date-fns/locale";
export function formatDate(date, options) {
    if (!date)
        return "";
    const { formatStr = "dd.MM.yyyy", locale = de } = options || {};
    const dateObj = typeof date === "string" || typeof date === "number"
        ? new Date(date)
        : date;
    return formatDateFns(dateObj, formatStr, { locale });
}
//# sourceMappingURL=format-date.js.map