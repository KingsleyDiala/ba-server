import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock countries service
jest.unstable_mockModule("../../../src/services/db/countries.js", () => ({
  __esModule: true,
  getAllCountriesService: jest.fn(),
}));

// Import mocked services
const countriesService = (await import("../../../src/services/db/countries.js")) as any;

// Import controller functions
const { getAllCountriesController } = await import("../../../src/controllers/countries.js");

describe("Countries Controller Tests", () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      body: {},
      params: {},
      query: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  describe("getAllCountriesController", () => {
    const mockCountries = [
      {
        translations: {
          deu: { common: "Deutschland" },
          eng: { common: "Germany" },
        },
        flags: {
          png: "https://flagcdn.com/w320/de.png",
          svg: "https://flagcdn.com/de.svg",
        },
      },
      {
        translations: {
          deu: { common: "Frankreich" },
          eng: { common: "France" },
        },
        flags: {
          png: "https://flagcdn.com/w320/fr.png",
          svg: "https://flagcdn.com/fr.svg",
        },
      },
      {
        translations: {
          deu: { common: "Spanien" },
          eng: { common: "Spain" },
        },
        flags: {
          png: "https://flagcdn.com/w320/es.png",
          svg: "https://flagcdn.com/es.svg",
        },
      },
    ];

    it("should get all countries successfully", async () => {
      countriesService.getAllCountriesService.mockResolvedValue(mockCountries);

      await getAllCountriesController(mockReq, mockRes, mockNext);

      expect(countriesService.getAllCountriesService).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(mockCountries);
    });

    it("should return empty array when no countries found", async () => {
      countriesService.getAllCountriesService.mockResolvedValue([]);

      await getAllCountriesController(mockReq, mockRes, mockNext);

      expect(countriesService.getAllCountriesService).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith([]);
    });

    it("should handle service errors gracefully", async () => {
      const mockError = new Error("External API error");
      countriesService.getAllCountriesService.mockRejectedValue(mockError);

      await getAllCountriesController(mockReq, mockRes, mockNext);

      expect(countriesService.getAllCountriesService).toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalledWith(mockError);
    });

    it("should handle network timeout errors", async () => {
      const timeoutError = new Error("Network timeout");
      (timeoutError as any).code = "ETIMEDOUT";
      countriesService.getAllCountriesService.mockRejectedValue(timeoutError);

      await getAllCountriesController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(timeoutError);
    });

    it("should pass all countries with correct data structure", async () => {
      countriesService.getAllCountriesService.mockResolvedValue(mockCountries);

      await getAllCountriesController(mockReq, mockRes, mockNext);

      const responseData = mockRes.json.mock.calls[0][0];
      expect(Array.isArray(responseData)).toBe(true);
      expect(responseData.length).toBe(3);

      // Verify data structure
      responseData.forEach((country: any) => {
        expect(country).toHaveProperty("translations");
        expect(country).toHaveProperty("flags");
        expect(country.translations).toHaveProperty("deu");
        expect(country.flags).toHaveProperty("png");
        expect(country.flags).toHaveProperty("svg");
      });
    });

    it("should handle 503 service unavailable errors from external API", async () => {
      const serviceError = new Error("Service Unavailable");
      (serviceError as any).response = { status: 503 };
      countriesService.getAllCountriesService.mockRejectedValue(serviceError);

      await getAllCountriesController(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(serviceError);
    });
  });
});
