/**
 * Account Lockout Service
 *
 * Handles account lockout functionality for security:
 * - Tracking failed login attempts
 * - Locking accounts after threshold is exceeded
 * - Escalating lockout duration for repeat offenders
 * - Automatic and manual account unlock
 */

import prisma from "../../../prismaClient.js";
import { logAccountLockout, logAccountUnlock } from "./security-logging-service.js";
import { logger } from "../../../utils/logger.js";

// Lockout configuration - can be overridden via environment variables
const LOCKOUT_CONFIG = {
  MAX_FAILED_ATTEMPTS: parseInt(process.env.LOCKOUT_MAX_ATTEMPTS || "5", 10),
  LOCKOUT_DURATION_MINUTES: parseInt(process.env.LOCKOUT_DURATION_MINUTES || "15", 10),
  LOCKOUT_ESCALATION_MULTIPLIER: parseInt(process.env.LOCKOUT_ESCALATION_MULTIPLIER || "2", 10),
  MAX_LOCKOUT_DURATION_MINUTES: parseInt(process.env.LOCKOUT_MAX_DURATION_MINUTES || "1440", 10), // 24 hours
};

export interface LockoutStatus {
  isLocked: boolean;
  remainingAttempts: number;
  lockoutUntil: Date | null;
  lockoutDurationMinutes: number;
}

/**
 * Check if account is currently locked
 */
export async function checkAccountLockout(accountId: string): Promise<LockoutStatus> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: {
      failed_login_attempts: true,
      lockout_until: true,
      lockout_count: true,
    },
  });

  if (!account) {
    return {
      isLocked: false,
      remainingAttempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS,
      lockoutUntil: null,
      lockoutDurationMinutes: 0,
    };
  }

  const now = new Date();
  const isLocked = account.lockout_until !== null && account.lockout_until > now;

  // If lockout has expired, it will be cleared on next failed attempt
  // or successful login

  // Calculate next lockout duration based on lockout history (for display purposes)
  const lockoutDurationMinutes = calculateLockoutDuration(account.lockout_count);

  return {
    isLocked,
    remainingAttempts: isLocked
      ? 0
      : Math.max(0, LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - account.failed_login_attempts),
    lockoutUntil: isLocked ? account.lockout_until : null,
    lockoutDurationMinutes: isLocked ? lockoutDurationMinutes : 0,
  };
}

/**
 * Calculate lockout duration based on lockout count with escalation
 */
function calculateLockoutDuration(lockoutCount: number): number {
  const baseDuration = LOCKOUT_CONFIG.LOCKOUT_DURATION_MINUTES;
  const multiplier = Math.pow(LOCKOUT_CONFIG.LOCKOUT_ESCALATION_MULTIPLIER, lockoutCount);
  return Math.min(baseDuration * multiplier, LOCKOUT_CONFIG.MAX_LOCKOUT_DURATION_MINUTES);
}

/**
 * Record a failed login attempt and potentially lock the account
 */
export async function recordFailedLoginAttempt(
  accountId: string,
  ipAddress?: string,
  userAgent?: string
): Promise<LockoutStatus> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: {
      failed_login_attempts: true,
      lockout_count: true,
      lockout_until: true,
    },
  });

  if (!account) {
    return {
      isLocked: false,
      remainingAttempts: LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS,
      lockoutUntil: null,
      lockoutDurationMinutes: 0,
    };
  }

  const now = new Date();

  // Reset failed attempts if previous lockout has expired
  const previousLockoutExpired = account.lockout_until !== null && account.lockout_until < now;
  const currentAttempts = previousLockoutExpired ? 0 : account.failed_login_attempts;

  const newAttempts = currentAttempts + 1;
  const shouldLock = newAttempts >= LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS;

  let lockoutUntil: Date | null = null;
  let newLockoutCount = account.lockout_count;
  let lockoutDurationMinutes = 0;

  if (shouldLock) {
    // Calculate lockout duration with escalation
    lockoutDurationMinutes = calculateLockoutDuration(account.lockout_count);
    lockoutUntil = new Date(now.getTime() + lockoutDurationMinutes * 60 * 1000);
    newLockoutCount = account.lockout_count + 1;

    // Log account lockout event
    await logAccountLockout(
      accountId,
      lockoutUntil,
      lockoutDurationMinutes,
      newAttempts,
      ipAddress,
      userAgent
    );

    logger.warn("Account locked due to failed login attempts", {
      accountId,
      failedAttempts: newAttempts,
      lockoutUntil: lockoutUntil.toISOString(),
      lockoutCount: newLockoutCount,
      lockoutDurationMinutes,
    });
  }

  // Update account with new values
  await prisma.account.update({
    where: { id: accountId },
    data: {
      failed_login_attempts: shouldLock ? 0 : newAttempts, // Reset counter after locking
      last_failed_login_at: now,
      lockout_until: lockoutUntil,
      lockout_count: newLockoutCount,
    },
  });

  return {
    isLocked: shouldLock,
    remainingAttempts: shouldLock ? 0 : LOCKOUT_CONFIG.MAX_FAILED_ATTEMPTS - newAttempts,
    lockoutUntil,
    lockoutDurationMinutes,
  };
}

/**
 * Clear failed login attempts after successful login
 */
export async function clearFailedLoginAttempts(accountId: string): Promise<void> {
  try {
    await prisma.account.update({
      where: { id: accountId },
      data: {
        failed_login_attempts: 0,
        lockout_until: null,
        // Note: we don't reset lockout_count to maintain history
      },
    });

    logger.debug("Cleared failed login attempts", { accountId });
  } catch (error) {
    logger.error("Failed to clear failed login attempts", { error, accountId });
  }
}

/**
 * Manually unlock an account (admin action)
 */
export async function unlockAccount(
  accountId: string,
  unlockedBy: string,
  ipAddress?: string,
  userAgent?: string
): Promise<boolean> {
  try {
    await prisma.account.update({
      where: { id: accountId },
      data: {
        failed_login_attempts: 0,
        lockout_until: null,
      },
    });

    // Log the unlock event
    await logAccountUnlock(accountId, unlockedBy, "manual", ipAddress, userAgent);

    logger.info("Account manually unlocked", { accountId, unlockedBy });
    return true;
  } catch (error) {
    logger.error("Failed to unlock account", { error, accountId, unlockedBy });
    return false;
  }
}

/**
 * Get remaining lockout time in minutes
 */
export function getRemainingLockoutMinutes(lockoutUntil: Date | null): number {
  if (!lockoutUntil) {
    return 0;
  }

  const now = new Date();
  const remainingMs = lockoutUntil.getTime() - now.getTime();

  if (remainingMs <= 0) {
    return 0;
  }

  return Math.ceil(remainingMs / (60 * 1000));
}

/**
 * Check if an IP address has too many failed attempts across all accounts
 * This helps detect brute force attacks targeting multiple accounts
 */
export async function checkIpAddressThrottle(
  ipAddress: string,
  windowMinutes: number = 15,
  maxAttempts: number = 50
): Promise<{ isThrottled: boolean; attemptCount: number }> {
  const windowStart = new Date(Date.now() - windowMinutes * 60 * 1000);

  const attemptCount = await prisma.loginLog.count({
    where: {
      ip_address: ipAddress,
      login_at: { gte: windowStart },
      login_status: {
        in: ["FAILED_CREDENTIALS", "FAILED_ACCOUNT_NOT_FOUND", "FAILED_2FA", "FAILED_2FA_BACKUP"],
      },
    },
  });

  return {
    isThrottled: attemptCount >= maxAttempts,
    attemptCount,
  };
}

export { LOCKOUT_CONFIG };
