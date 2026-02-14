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
  permissions?: string[];
  fahrschuleId?: string;
  entityType?: string;
  entityId?: string;
}

/**
 * Common permission sets for testing
 */
export const testPermissions = {
  // Student permissions
  student: ["BOOK_LESSONS", "CANCEL_LESSONS", "VIEW_OWN_LESSONS", "VIEW_OWN_PROFILE"],
  // Instructor permissions
  instructor: [
    "MANAGE_BOOKINGS",
    "MANAGE_SCHEDULE",
    "VIEW_STUDENTS",
    "VIEW_OWN_LESSONS",
    "VIEW_OWN_PROFILE",
    "MANAGE_AVAILABILITY",
  ],
  // Admin permissions
  admin: [
    "MANAGE_BOOKINGS",
    "MANAGE_SCHEDULE",
    "MANAGE_STUDENTS",
    "MANAGE_INSTRUCTORS",
    "MANAGE_PAYMENTS",
    "MANAGE_INVOICES",
    "VIEW_ANALYTICS",
    "MANAGE_SETTINGS",
    "VIEW_STUDENTS",
    "VIEW_INSTRUCTORS",
  ],
  // Owner permissions (all)
  owner: [
    "MANAGE_BOOKINGS",
    "MANAGE_SCHEDULE",
    "MANAGE_STUDENTS",
    "MANAGE_INSTRUCTORS",
    "MANAGE_PAYMENTS",
    "MANAGE_INVOICES",
    "VIEW_ANALYTICS",
    "MANAGE_SETTINGS",
    "MANAGE_FAHRSCHULE",
    "VIEW_STUDENTS",
    "VIEW_INSTRUCTORS",
    "MANAGE_ROLES",
    "MANAGE_USERS",
  ],
  // No permissions (for testing unauthorized access)
  none: [],
} as const;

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
    permissions: user.permissions || [],
    fahrschuleId: user.fahrschuleId,
    entityType: user.entityType,
    entityId: user.entityId,
  };

  return jwt.sign(payload, secret, { expiresIn: expiresIn as any });
};

/**
 * Create a test token with specific permissions
 */
export const createTestTokenWithPermissions = (
  permissions: string[],
  userOverrides: Partial<TestUser> = {}
): string => {
  return createTestToken({
    ...userOverrides,
    permissions,
  });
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
 * Test user fixtures with permissions
 */
export const testUsers = {
  admin: {
    id: "admin-user-id",
    email: "admin@example.com",
    firstName: "Admin",
    lastName: "User",
    role: "admin",
    accountId: "admin-account-id",
    permissions: testPermissions.admin,
    fahrschuleId: "test-fahrschule-id",
    entityType: "ADMIN",
    entityId: "admin-entity-id",
  },
  owner: {
    id: "owner-user-id",
    email: "owner@example.com",
    firstName: "Owner",
    lastName: "User",
    role: "owner",
    accountId: "owner-account-id",
    permissions: testPermissions.owner,
    fahrschuleId: "test-fahrschule-id",
    entityType: "OWNER",
    entityId: "owner-entity-id",
  },
  instructor: {
    id: "instructor-user-id",
    email: "instructor@example.com",
    firstName: "Instructor",
    lastName: "User",
    role: "instructor",
    accountId: "instructor-account-id",
    permissions: testPermissions.instructor,
    fahrschuleId: "test-fahrschule-id",
    entityType: "INSTRUCTOR",
    entityId: "instructor-entity-id",
  },
  student: {
    id: "student-user-id",
    email: "student@example.com",
    firstName: "Student",
    lastName: "User",
    role: "student",
    accountId: "student-account-id",
    permissions: testPermissions.student,
    fahrschuleId: "test-fahrschule-id",
    entityType: "STUDENT",
    entityId: "student-entity-id",
  },
  regularUser: {
    id: "regular-user-id",
    email: "user@example.com",
    firstName: "Regular",
    lastName: "User",
    role: "user",
    accountId: "regular-account-id",
    permissions: testPermissions.none,
  },
  noPermissions: {
    id: "no-perms-user-id",
    email: "noperms@example.com",
    firstName: "No",
    lastName: "Permissions",
    role: "user",
    accountId: "no-perms-account-id",
    permissions: [],
  },
} as const;

/**
 * Create test user with custom permissions
 * @param baseUser - Base user to extend
 * @param permissions - Permissions to assign
 */
export const createTestUserWithPermissions = (
  baseUser: Partial<TestUser>,
  permissions: string[]
): TestUser => ({
  id: baseUser.id || `test-user-${Date.now()}`,
  email: baseUser.email || `test-${Date.now()}@example.com`,
  firstName: baseUser.firstName || "Test",
  lastName: baseUser.lastName || "User",
  role: baseUser.role || "user",
  accountId: baseUser.accountId || `test-account-${Date.now()}`,
  permissions,
  fahrschuleId: baseUser.fahrschuleId,
  entityType: baseUser.entityType,
  entityId: baseUser.entityId,
});

/**
 * Get authentication header for a test user
 */
export const getAuthHeader = (user: Partial<TestUser>): { Authorization: string } => ({
  Authorization: `Bearer ${createTestToken(user)}`,
});

/**
 * Get authentication header with specific permissions
 */
export const getAuthHeaderWithPermissions = (
  permissions: string[],
  userOverrides: Partial<TestUser> = {}
): { Authorization: string } => ({
  Authorization: `Bearer ${createTestTokenWithPermissions(permissions, userOverrides)}`,
});
