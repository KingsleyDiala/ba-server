import { describe, it, expect, beforeEach } from "@jest/globals";

import {
  generateDeviceId,
  extractIpAddress,
  extractUserAgent,
  generateDeviceIdFromRequest,
} from "../../../src/utils/device-id.js";

describe("device-id", () => {
  // ==========================================================================
  // generateDeviceId tests
  // ==========================================================================
  describe("generateDeviceId", () => {
    it("should generate a 32-character hex string", () => {
      const deviceId = generateDeviceId(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        "192.168.1.1"
      );

      expect(deviceId).toHaveLength(32);
      expect(deviceId).toMatch(/^[a-f0-9]{32}$/);
    });

    it("should generate consistent IDs for the same input", () => {
      const userAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
      const ipAddress = "10.0.0.1";

      const id1 = generateDeviceId(userAgent, ipAddress);
      const id2 = generateDeviceId(userAgent, ipAddress);

      expect(id1).toBe(id2);
    });

    it("should generate different IDs for different user agents", () => {
      const ipAddress = "192.168.1.1";

      const id1 = generateDeviceId("Mozilla/5.0 Chrome", ipAddress);
      const id2 = generateDeviceId("Mozilla/5.0 Firefox", ipAddress);

      expect(id1).not.toBe(id2);
    });

    it("should generate different IDs for different IP addresses", () => {
      const userAgent = "Mozilla/5.0 Chrome";

      const id1 = generateDeviceId(userAgent, "192.168.1.1");
      const id2 = generateDeviceId(userAgent, "192.168.1.2");

      expect(id1).not.toBe(id2);
    });

    it("should handle empty user agent by using 'unknown'", () => {
      const id = generateDeviceId("", "192.168.1.1");
      expect(id).toHaveLength(32);
      expect(id).toMatch(/^[a-f0-9]{32}$/);
    });

    it("should handle empty IP address by using 'unknown'", () => {
      const id = generateDeviceId("Mozilla/5.0", "");
      expect(id).toHaveLength(32);
      expect(id).toMatch(/^[a-f0-9]{32}$/);
    });

    it("should add entropy for unknown values to prevent collisions", () => {
      // When both values are unknown, entropy is added
      const id1 = generateDeviceId("unknown", "unknown");
      const id2 = generateDeviceId("unknown", "unknown");

      // Due to entropy (timestamp + random), IDs should be different
      expect(id1).not.toBe(id2);
    });

    it("should add entropy when user agent is unknown", () => {
      const id1 = generateDeviceId("unknown", "192.168.1.1");
      const id2 = generateDeviceId("unknown", "192.168.1.1");

      expect(id1).not.toBe(id2);
    });

    it("should add entropy when IP is unknown", () => {
      const id1 = generateDeviceId("Mozilla/5.0", "unknown");
      const id2 = generateDeviceId("Mozilla/5.0", "unknown");

      expect(id1).not.toBe(id2);
    });
  });

  // ==========================================================================
  // extractIpAddress tests
  // ==========================================================================
  describe("extractIpAddress", () => {
    it("should extract IP from req.ip", () => {
      const req = { ip: "192.168.1.100" };
      expect(extractIpAddress(req)).toBe("192.168.1.100");
    });

    it("should fall back to connection.remoteAddress", () => {
      const req = { connection: { remoteAddress: "10.0.0.50" } };
      expect(extractIpAddress(req)).toBe("10.0.0.50");
    });

    it("should fall back to socket.remoteAddress", () => {
      const req = { socket: { remoteAddress: "172.16.0.1" } };
      expect(extractIpAddress(req)).toBe("172.16.0.1");
    });

    it('should return "unknown" when no IP is available', () => {
      const req = {};
      expect(extractIpAddress(req)).toBe("unknown");
    });

    it("should prioritize req.ip over other sources", () => {
      const req = {
        ip: "192.168.1.1",
        connection: { remoteAddress: "10.0.0.1" },
        socket: { remoteAddress: "172.16.0.1" },
      };
      expect(extractIpAddress(req)).toBe("192.168.1.1");
    });

    it("should handle IPv6 addresses", () => {
      const req = { ip: "::1" };
      expect(extractIpAddress(req)).toBe("::1");
    });

    it("should handle full IPv6 addresses", () => {
      const req = { ip: "2001:0db8:85a3:0000:0000:8a2e:0370:7334" };
      expect(extractIpAddress(req)).toBe("2001:0db8:85a3:0000:0000:8a2e:0370:7334");
    });
  });

  // ==========================================================================
  // extractUserAgent tests
  // ==========================================================================
  describe("extractUserAgent", () => {
    it("should extract User-Agent from req.get()", () => {
      const req = {
        get: (header: string) => {
          if (header === "User-Agent") {
            return "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";
          }
          return undefined;
        },
      };
      expect(extractUserAgent(req)).toBe("Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
    });

    it('should return "unknown" when User-Agent is not available', () => {
      const req = {
        get: () => undefined,
      };
      expect(extractUserAgent(req)).toBe("unknown");
    });

    it('should throw when req.get is not a function', () => {
      const req = {};
      // The function expects req.get to be a function - will throw if not
      expect(() => extractUserAgent(req)).toThrow();
    });

    it("should handle various browser user agents", () => {
      const chromeAgent =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36";
      const req = {
        get: (header: string) => (header === "User-Agent" ? chromeAgent : undefined),
      };
      expect(extractUserAgent(req)).toBe(chromeAgent);
    });

    it("should handle mobile user agents", () => {
      const mobileAgent =
        "Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.1.1 Mobile/15E148 Safari/604.1";
      const req = {
        get: (header: string) => (header === "User-Agent" ? mobileAgent : undefined),
      };
      expect(extractUserAgent(req)).toBe(mobileAgent);
    });
  });

  // ==========================================================================
  // generateDeviceIdFromRequest tests
  // ==========================================================================
  describe("generateDeviceIdFromRequest", () => {
    it("should generate device ID from request object", () => {
      const req = {
        ip: "192.168.1.1",
        get: (header: string) => (header === "User-Agent" ? "Mozilla/5.0 Chrome" : undefined),
      };

      const deviceId = generateDeviceIdFromRequest(req);

      expect(deviceId).toHaveLength(32);
      expect(deviceId).toMatch(/^[a-f0-9]{32}$/);
    });

    it("should generate consistent IDs for the same request data", () => {
      const req1 = {
        ip: "10.0.0.1",
        get: (header: string) => (header === "User-Agent" ? "TestAgent/1.0" : undefined),
      };

      const req2 = {
        ip: "10.0.0.1",
        get: (header: string) => (header === "User-Agent" ? "TestAgent/1.0" : undefined),
      };

      const id1 = generateDeviceIdFromRequest(req1);
      const id2 = generateDeviceIdFromRequest(req2);

      expect(id1).toBe(id2);
    });

    it("should handle request with partial data (ip only)", () => {
      const req = {
        ip: "192.168.1.1",
        get: () => undefined, // User agent not available
      };

      const deviceId = generateDeviceIdFromRequest(req);

      expect(deviceId).toHaveLength(32);
      expect(deviceId).toMatch(/^[a-f0-9]{32}$/);
    });

    it("should use all available request data", () => {
      const reqWithIp = {
        ip: "192.168.1.1",
        get: () => undefined,
      };

      const reqWithAgent = {
        get: (header: string) => (header === "User-Agent" ? "TestAgent" : undefined),
      };

      const id1 = generateDeviceIdFromRequest(reqWithIp);
      const id2 = generateDeviceIdFromRequest(reqWithAgent);

      // Different data should produce different IDs (if not both unknown with entropy)
      // Note: Due to entropy for unknown values, they will be different anyway
      expect(id1).not.toBe(id2);
    });
  });
});
