import { jest } from "@jest/globals";
import { Request, Response, NextFunction } from "express";

/**
 * Mock Test Helpers
 * Utilities for creating mock objects in tests
 */

/**
 * Mock Express Response object
 */
export class MockResponse {
  public statusCode = 200;
  public data: any = null;
  private headers: Record<string, string> = {};
  public status = jest.fn().mockImplementation(((code: number) => {
    this.statusCode = code;
    return this;
  }) as any);
  public json = jest.fn().mockImplementation(((data: any) => {
    this.data = data;
    return this;
  }) as any);
  public send = jest.fn().mockImplementation(((data: any) => {
    this.data = data;
    return this;
  }) as any);
  public cookie = jest.fn().mockImplementation(((name: string, value: string, options?: any) => {
    this.headers[`Set-Cookie-${name}`] = value;
    return this;
  }) as any);
  public clearCookie = jest.fn().mockImplementation(((name: string, options?: any) => {
    delete this.headers[`Set-Cookie-${name}`];
    return this;
  }) as any);
  public set = jest.fn().mockImplementation(((field: string, value: string) => {
    this.headers[field] = value;
    return this;
  }) as any);
  public get = jest.fn().mockImplementation(((field: string) => {
    return this.headers[field];
  }) as any);

  getHeaders(): Record<string, string> {
    return { ...this.headers };
  }
}

/**
 * Mock Express Request object
 */
export class MockRequest implements Partial<Request> {
  public params: any = {};
  public query: any = {};
  public body: any = {};
  public headers: any = {};
  public user?: any;
  public ip: string = "127.0.0.1";
  public ips: string[] = [];
  public url: string = "/";
  public path: string = "/";
  public method: string = "GET";
  public protocol: string = "http";
  public secure: boolean = false;
  public app: any;

  constructor(overrides: Partial<Request> = {}) {
    // Initialize app first to ensure it's always available
    this.app = {
      get: jest.fn().mockImplementation(((setting: string) => {
        // Express app settings that rate limiters commonly check
        const settings: Record<string, any> = {
          "trust proxy": false,
          "x-powered-by": true,
          "case sensitive routing": false,
          "strict routing": false,
          "view cache": true,
          "view engine": undefined,
          views: undefined,
          env: "test",
          "subdomain offset": 2,
          etag: "weak",
          "jsonp callback name": "callback",
          "json escape": false,
          "json replacer": undefined,
          "json spaces": undefined,
        };
        return settings[setting] !== undefined ? settings[setting] : false;
      }) as any),
      set: jest.fn(),
      enabled: jest.fn().mockImplementation(((setting: string) => {
        const enabledSettings = ["x-powered-by", "view cache"];
        return enabledSettings.includes(setting);
      }) as any),
      disabled: jest.fn().mockImplementation(((setting: string) => {
        const disabledSettings = ["trust proxy", "case sensitive routing", "strict routing"];
        return disabledSettings.includes(setting);
      }) as any),
      settings: {
        "trust proxy": false,
        "x-powered-by": true,
        "case sensitive routing": false,
        "strict routing": false,
        "view cache": true,
        env: "test",
        "subdomain offset": 2,
        etag: "weak",
        "jsonp callback name": "callback",
        "json escape": false,
        "json replacer": undefined,
        "json spaces": undefined,
      },
      locals: {},
    };

    // Apply overrides after setting defaults
    Object.assign(this, overrides);

    // Ensure app is never overwritten by undefined
    if (!this.app || typeof this.app.get !== "function") {
      this.app = {
        get: jest.fn().mockReturnValue(false),
        set: jest.fn(),
        enabled: jest.fn().mockReturnValue(false),
        disabled: jest.fn().mockReturnValue(true),
        settings: { "trust proxy": false },
        locals: {},
      };
    }
  }

  // Mock the get method that express-rate-limit uses
  public get(name: "set-cookie"): string[] | undefined;
  public get(name: string): string | undefined;
  public get(name: string): string | string[] | undefined {
    if (name.toLowerCase() === "x-forwarded-for") {
      return undefined;
    }
    if (name.toLowerCase() === "set-cookie") {
      return undefined;
    }
    return this.headers[name.toLowerCase()] || undefined;
  }
}

/**
 * Mock Next Function
 */
export const createMockNext = (): NextFunction => {
  return jest.fn() as NextFunction;
};

export const mockNext = (): NextFunction => {
  return jest.fn() as NextFunction;
};

/**
 * Create a complete Express middleware test context
 */
export const createMiddlewareContext = (
  reqOverrides: Partial<Request> = {},
  resOverrides: Partial<Response> = {}
) => {
  const req = new MockRequest(reqOverrides) as any;
  const res = new MockResponse() as any;
  const next = mockNext();

  // Apply response overrides
  Object.assign(res, resOverrides);

  return { req, res, next };
};

/**
 * Mock Prisma Client
 */
export const createMockPrismaClient = () => {
  return {
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      upsert: jest.fn(),
      count: jest.fn(),
    },
    account: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      upsert: jest.fn(),
    },
    session: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
      upsert: jest.fn(),
    },
    refreshToken: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
      upsert: jest.fn(),
    },
    trainingCourse: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      upsert: jest.fn(),
    },
    lesson: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      upsert: jest.fn(),
    },
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $transaction: jest.fn(),
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
  };
};

/**
 * Mock console methods for testing
 */
export const mockConsole = () => {
  const originalConsole = { ...console };

  const mockedConsole = {
    log: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  };

  // Replace console methods
  Object.assign(console, mockedConsole);

  return {
    mocks: mockedConsole,
    restore: () => {
      Object.assign(console, originalConsole);
    },
  };
};

/**
 * Helper to create mock functions with common patterns
 */
export const createMockFunction = <T extends (...args: any[]) => any>(implementation?: T) => {
  if (implementation) {
    return jest.fn(implementation);
  }
  return jest.fn();
};
