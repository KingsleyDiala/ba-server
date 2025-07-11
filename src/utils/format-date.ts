import { format as formatDateFns, Locale } from "date-fns";
import { de } from "date-fns/locale";

type FormatDateOptions = {
  formatStr?: string; // e.g. 'dd.MM.yyyy' or 'yyyy-MM-dd'
  locale?: Locale;
};

export function formatDate(
  date: Date | string | number,
  options?: FormatDateOptions
): string {
  if (!date) return "";
  const { formatStr = "dd.MM.yyyy", locale = de } = options || {};
  const dateObj =
    typeof date === "string" || typeof date === "number"
      ? new Date(date)
      : date;
  return formatDateFns(dateObj, formatStr, { locale });
}
