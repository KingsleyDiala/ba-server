/**
 * Authentication Test Helpers
 * Utilities for testing authentication flows
 */

import jwt, { SignOptions } from "jsonwebtoken";
import { Request, Response } from "express";

export interface TestUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  accountId?: string;
}

/**
 * Create a test JWT token
 */
export const createTestToken = (user: Partial<TestUser>, expiresIn = "1h"): string => {
  const secret = process.env.JWT_SECRET || "test-secret";

  const payload = {
    id: user.id || "test-user-id",
    email: user.email || "test@example.com",
    role: user.role || "user",
    accountId: user.accountId || "test-account-id",
  };

  return jwt.sign(payload, secret, { expiresIn: expiresIn as any });
};

/**
 * Create an expired test token
 */
export const createExpiredTestToken = (user: Partial<TestUser>): string => {
  return createTestToken(user, "-1h"); // Expired 1 hour ago
};

/**
 * Create authenticated request mock
 */
export const createAuthenticatedRequest = (user: Partial<TestUser>, overrides: any = {}): any => {
  const token = createTestToken(user);

  return {
    headers: {
      authorization: `Bearer ${token}`,
      ...overrides.headers,
    },
    user: {
      id: user.id || "test-user-id",
      email: user.email || "test@example.com",
      role: user.role || "user",
      accountId: user.accountId || "test-account-id",
      ...user,
    },
    ...overrides,
  };
};

/**
 * Create unauthenticated request mock
 */
export const createUnauthenticatedRequest = (overrides: any = {}): any => {
  return {
    headers: {},
    ...overrides,
  };
};

/**
 * Mock authentication middleware
 */
export const mockAuthMiddleware = (user?: Partial<TestUser>) => {
  return (req: any, res: any, next: any) => {
    if (user) {
      req.user = {
        id: user.id || "test-user-id",
        email: user.email || "test@example.com",
        role: user.role || "user",
        accountId: user.accountId || "test-account-id",
        ...user,
      };
    }
    next();
  };
};

/**
 * Test user fixtures
 */
export const testUsers = {
  admin: {
    id: "admin-user-id",
    email: "admin@example.com",
    firstName: "Admin",
    lastName: "User",
    role: "admin",
    accountId: "admin-account-id",
  },
  instructor: {
    id: "instructor-user-id",
    email: "instructor@example.com",
    firstName: "Instructor",
    lastName: "User",
    role: "instructor",
    accountId: "instructor-account-id",
  },
  student: {
    id: "student-user-id",
    email: "student@example.com",
    firstName: "Student",
    lastName: "User",
    role: "student",
    accountId: "student-account-id",
  },
  regularUser: {
    id: "regular-user-id",
    email: "user@example.com",
    firstName: "Regular",
    lastName: "User",
    role: "user",
    accountId: "regular-account-id",
  },
} as const;
