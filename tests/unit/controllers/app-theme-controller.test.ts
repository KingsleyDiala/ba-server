import { jest } from "@jest/globals";

// Mock express-async-handler
jest.unstable_mockModule("express-async-handler", () => ({
  __esModule: true,
  default: jest.fn(fn => fn),
}));

// Mock database services
jest.unstable_mockModule("../../../src/services/db/index.js", () => ({
  __esModule: true,
  getRecord: jest.fn(),
  checkRecordExists: jest.fn(),
}));

// Mock database pool
jest.unstable_mockModule("../../../src/config/db.js", () => ({
  __esModule: true,
  default: {
    query: jest.fn(),
  },
}));

// Import mocked services
const dbServices = (await import("../../../src/services/db/index.js")) as any;
const pool = (await import("../../../src/config/db.js")) as any;

// Import controller functions
const { getAppTheme, updateAppTheme } = await import(
  "../../../src/controllers/appThemeController.js"
);

describe("App Theme Controller Tests", () => {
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

  describe("getAppTheme", () => {
    const mockTheme = {
      id: "theme-1",
      user_id: "user-1",
      layout_type: "horizontal",
      layout_color: "light",
      layout_width: "fluid",
      menu_position: "fixed",
      sidebar_type: "default",
      sidebar_theme: "light",
      topbar_theme: "light",
    };

    it("should get theme for a user successfully", async () => {
      mockReq.body = { user_id: "user-1" };
      dbServices.getRecord.mockResolvedValue(mockTheme);

      await getAppTheme(mockReq, mockRes, mockNext);

      expect(dbServices.getRecord).toHaveBeenCalledWith({
        argument: "user-1",
        table_name: "dashboard_theme",
        column_name: "user_id",
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(mockTheme);
    });

    it("should return null when user has no theme configured", async () => {
      mockReq.body = { user_id: "user-2" };
      dbServices.getRecord.mockResolvedValue(null);

      await getAppTheme(mockReq, mockRes, mockNext);

      expect(dbServices.getRecord).toHaveBeenCalledWith({
        argument: "user-2",
        table_name: "dashboard_theme",
        column_name: "user_id",
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(null);
    });

    it("should handle missing user_id gracefully", async () => {
      mockReq.body = {};
      dbServices.getRecord.mockResolvedValue(null);

      await getAppTheme(mockReq, mockRes, mockNext);

      expect(dbServices.getRecord).toHaveBeenCalledWith({
        argument: undefined,
        table_name: "dashboard_theme",
        column_name: "user_id",
      });
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });

  describe("updateAppTheme", () => {
    const mockThemeData = {
      user_id: "user-1",
      layout_type: "vertical",
      layout_color: "dark",
      layout_width: "boxed",
      menu_position: "scrollable",
      sidebar_type: "compact",
      sidebar_theme: "dark",
      topbar_theme: "dark",
    };

    const mockUpdatedTheme = [
      {
        id: "theme-1",
        ...mockThemeData,
        updated_at: new Date().toISOString(),
      },
    ];

    it("should update theme successfully when record exists", async () => {
      mockReq.body = mockThemeData;
      dbServices.checkRecordExists.mockResolvedValue(true);
      pool.default.query.mockResolvedValue({ rows: mockUpdatedTheme });

      await updateAppTheme(mockReq, mockRes, mockNext);

      expect(dbServices.checkRecordExists).toHaveBeenCalledWith({
        argument: "user-1",
        tableName: "dashboard_theme",
        columnName: "user_id",
      });
      expect(pool.default.query).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE dashboard_theme"),
        [
          "user-1",
          "vertical",
          "dark",
          "boxed",
          "scrollable",
          "compact",
          "dark",
          "dark",
        ]
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(mockUpdatedTheme);
    });

    it("should throw error when record does not exist", async () => {
      mockReq.body = mockThemeData;
      dbServices.checkRecordExists.mockResolvedValue(false);

      await expect(updateAppTheme(mockReq, mockRes, mockNext)).rejects.toThrow(
        `Record not found! Cannot update record with user id user-1.`
      );

      expect(dbServices.checkRecordExists).toHaveBeenCalledWith({
        argument: "user-1",
        tableName: "dashboard_theme",
        columnName: "user_id",
      });
      expect(pool.default.query).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it("should throw error when update fails", async () => {
      mockReq.body = mockThemeData;
      dbServices.checkRecordExists.mockResolvedValue(true);
      pool.default.query.mockResolvedValue(null);

      await expect(updateAppTheme(mockReq, mockRes, mockNext)).rejects.toThrow(
        "Something went wrong while updating record. Try again."
      );

      expect(mockRes.status).toHaveBeenCalledWith(402);
    });

    it("should handle partial theme updates", async () => {
      const partialThemeData = {
        user_id: "user-1",
        layout_type: "horizontal",
        layout_color: undefined,
        layout_width: undefined,
        menu_position: undefined,
        sidebar_type: undefined,
        sidebar_theme: undefined,
        topbar_theme: undefined,
      };

      mockReq.body = partialThemeData;
      dbServices.checkRecordExists.mockResolvedValue(true);
      pool.default.query.mockResolvedValue({ rows: [{ id: "theme-1", ...partialThemeData }] });

      await updateAppTheme(mockReq, mockRes, mockNext);

      expect(pool.default.query).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE dashboard_theme"),
        expect.arrayContaining(["user-1", "horizontal"])
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
  });
});
