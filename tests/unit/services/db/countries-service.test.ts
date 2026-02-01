import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock axios
const mockAxiosGet = jest.fn();

jest.unstable_mockModule("axios", () => ({
  default: {
    get: mockAxiosGet,
  },
}));

let getAllCountriesService: typeof import("../../../../src/services/db/countries").getAllCountriesService;

beforeAll(async () => {
  const module = await import("../../../../src/services/db/countries.js");
  getAllCountriesService = module.getAllCountriesService;
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("countries-service", () => {
  describe("getAllCountriesService", () => {
    it("should fetch countries from REST Countries API", async () => {
      const mockCountries = [
        {
          translations: {
            deu: { common: "Deutschland" },
            eng: { common: "Germany" },
          },
          flags: {
            svg: "https://example.com/germany.svg",
            png: "https://example.com/germany.png",
          },
        },
        {
          translations: {
            deu: { common: "Frankreich" },
            eng: { common: "France" },
          },
          flags: {
            svg: "https://example.com/france.svg",
            png: "https://example.com/france.png",
          },
        },
      ];

      mockAxiosGet.mockResolvedValue({ data: mockCountries });

      const result = await getAllCountriesService();

      expect(mockAxiosGet).toHaveBeenCalledWith(
        "https://restcountries.com/v3.1/all?fields=translations,flags"
      );
      expect(result).toEqual(mockCountries);
    });

    it("should return correct data structure", async () => {
      const mockCountries = [
        {
          translations: {
            deu: { common: "Spanien" },
          },
          flags: {
            svg: "https://example.com/spain.svg",
          },
        },
      ];

      mockAxiosGet.mockResolvedValue({ data: mockCountries });

      const result = await getAllCountriesService();

      expect(result).toHaveLength(1);
      expect(result[0]).toHaveProperty("translations");
      expect(result[0]).toHaveProperty("flags");
    });

    it("should handle empty response", async () => {
      mockAxiosGet.mockResolvedValue({ data: [] });

      const result = await getAllCountriesService();

      expect(result).toEqual([]);
    });

    it("should propagate API errors", async () => {
      const apiError = new Error("API request failed");
      mockAxiosGet.mockRejectedValue(apiError);

      await expect(getAllCountriesService()).rejects.toThrow("API request failed");
    });

    it("should handle network errors", async () => {
      const networkError = new Error("Network Error");
      mockAxiosGet.mockRejectedValue(networkError);

      await expect(getAllCountriesService()).rejects.toThrow("Network Error");
    });

    it("should request only translations and flags fields", async () => {
      mockAxiosGet.mockResolvedValue({ data: [] });

      await getAllCountriesService();

      expect(mockAxiosGet).toHaveBeenCalledWith(
        expect.stringContaining("fields=translations,flags")
      );
    });

    it("should return data with multiple countries", async () => {
      const mockCountries = [
        { translations: { deu: { common: "Belgien" } }, flags: { svg: "be.svg" } },
        { translations: { deu: { common: "Niederlande" } }, flags: { svg: "nl.svg" } },
        { translations: { deu: { common: "Luxemburg" } }, flags: { svg: "lu.svg" } },
      ];

      mockAxiosGet.mockResolvedValue({ data: mockCountries });

      const result = await getAllCountriesService();

      expect(result).toHaveLength(3);
    });

    it("should handle timeout errors", async () => {
      const timeoutError = new Error("timeout of 30000ms exceeded");
      (timeoutError as NodeJS.ErrnoException).code = "ECONNABORTED";
      mockAxiosGet.mockRejectedValue(timeoutError);

      await expect(getAllCountriesService()).rejects.toThrow("timeout");
    });
  });
});
