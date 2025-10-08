/**
 * Document Translation Utilities
 * Handles localized text for document generation and previews
 */

/**
 * Get localized preview watermark text
 */
export function getPreviewText(language: string): string {
  const translations: Record<string, string> = {
    en: "PREVIEW",
    de: "VORSCHAU",
    fr: "APERÇU",
    es: "VISTA PREVIA",
    it: "ANTEPRIMA",
    pt: "VISUALIZAÇÃO",
    nl: "VOORBEELD",
    pl: "PODGLĄD",
    ru: "ПРЕДПРОСМОТР",
    ja: "プレビュー",
    ko: "미리보기",
    zh: "预览",
  };

  return translations[language] || translations["en"];
}

/**
 * Get localized page text for page numbering
 */
export function getPageText(language: string): string {
  const translations: Record<string, string> = {
    en: "Page",
    de: "Seite",
    fr: "Page",
    es: "Página",
    it: "Pagina",
    pt: "Página",
    nl: "Pagina",
    pl: "Strona",
    ru: "Страница",
    ja: "ページ",
    ko: "페이지",
    zh: "页面",
  };

  return translations[language] || translations["en"];
}
