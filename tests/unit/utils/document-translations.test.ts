import { describe, it, expect } from "@jest/globals";

import { getPreviewText, getPageText } from "../../../src/utils/document-translations.js";

describe("document-translations", () => {
  // ==========================================================================
  // getPreviewText tests
  // ==========================================================================
  describe("getPreviewText", () => {
    it("should return German preview text for 'de' language", () => {
      expect(getPreviewText("de")).toBe("VORSCHAU");
    });

    it("should return English preview text for 'en' language", () => {
      expect(getPreviewText("en")).toBe("PREVIEW");
    });

    it("should return French preview text for 'fr' language", () => {
      expect(getPreviewText("fr")).toBe("APERÇU");
    });

    it("should return Spanish preview text for 'es' language", () => {
      expect(getPreviewText("es")).toBe("VISTA PREVIA");
    });

    it("should return Italian preview text for 'it' language", () => {
      expect(getPreviewText("it")).toBe("ANTEPRIMA");
    });

    it("should return Portuguese preview text for 'pt' language", () => {
      expect(getPreviewText("pt")).toBe("VISUALIZAÇÃO");
    });

    it("should return Dutch preview text for 'nl' language", () => {
      expect(getPreviewText("nl")).toBe("VOORBEELD");
    });

    it("should return Polish preview text for 'pl' language", () => {
      expect(getPreviewText("pl")).toBe("PODGLĄD");
    });

    it("should return Russian preview text for 'ru' language", () => {
      expect(getPreviewText("ru")).toBe("ПРЕДПРОСМОТР");
    });

    it("should return Japanese preview text for 'ja' language", () => {
      expect(getPreviewText("ja")).toBe("プレビュー");
    });

    it("should return Korean preview text for 'ko' language", () => {
      expect(getPreviewText("ko")).toBe("미리보기");
    });

    it("should return Chinese preview text for 'zh' language", () => {
      expect(getPreviewText("zh")).toBe("预览");
    });

    it("should fallback to English for unsupported languages", () => {
      expect(getPreviewText("xx")).toBe("PREVIEW");
      expect(getPreviewText("ar")).toBe("PREVIEW");
      expect(getPreviewText("")).toBe("PREVIEW");
    });
  });

  // ==========================================================================
  // getPageText tests
  // ==========================================================================
  describe("getPageText", () => {
    it("should return German page text for 'de' language", () => {
      expect(getPageText("de")).toBe("Seite");
    });

    it("should return English page text for 'en' language", () => {
      expect(getPageText("en")).toBe("Page");
    });

    it("should return French page text for 'fr' language", () => {
      expect(getPageText("fr")).toBe("Page");
    });

    it("should return Spanish page text for 'es' language", () => {
      expect(getPageText("es")).toBe("Página");
    });

    it("should return Italian page text for 'it' language", () => {
      expect(getPageText("it")).toBe("Pagina");
    });

    it("should return Portuguese page text for 'pt' language", () => {
      expect(getPageText("pt")).toBe("Página");
    });

    it("should return Dutch page text for 'nl' language", () => {
      expect(getPageText("nl")).toBe("Pagina");
    });

    it("should return Polish page text for 'pl' language", () => {
      expect(getPageText("pl")).toBe("Strona");
    });

    it("should return Russian page text for 'ru' language", () => {
      expect(getPageText("ru")).toBe("Страница");
    });

    it("should return Japanese page text for 'ja' language", () => {
      expect(getPageText("ja")).toBe("ページ");
    });

    it("should return Korean page text for 'ko' language", () => {
      expect(getPageText("ko")).toBe("페이지");
    });

    it("should return Chinese page text for 'zh' language", () => {
      expect(getPageText("zh")).toBe("页面");
    });

    it("should fallback to English for unsupported languages", () => {
      expect(getPageText("xx")).toBe("Page");
      expect(getPageText("ar")).toBe("Page");
      expect(getPageText("")).toBe("Page");
    });
  });
});
