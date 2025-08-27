import { Request, Response, NextFunction } from "express";
import { env } from "../config/env.js";
import { decode } from "next-auth/jwt";

export interface NextAuthRequest extends Request {
  accessToken?: string;
  refreshToken?: string;
  userAccount?: any;
  isNextAuthRequest?: boolean;
}

/**
 * Get NextAuth session token from cookies
 * Checks both development and production cookie names
 * @param cookies - Request cookies object
 * @returns Session token string or undefined
 */
export const getNextAuthSessionToken = (cookies: any): string | undefined => {
  return cookies?.["next-auth.session-token"] || cookies?.["__Secure-next-auth.session-token"];
};

/**
 * Middleware to decrypt NextAuth session token using official NextAuth JWT utilities
 * This is the recommended and most reliable approach for handling NextAuth tokens
 * Supports both development and production cookie names
 */
export const decryptNextAuthToken = async (
  req: NextAuthRequest,
  _res: Response,
  next: NextFunction
) => {
  // Check for both development and production NextAuth cookie names
  const sessionToken = getNextAuthSessionToken(req.cookies);
  console.log("[NextAuth Middleware] Extracted sessionToken:", sessionToken);

  if (sessionToken) {
    try {
      const NEXTAUTH_SECRET = env.NEXTAUTH_SECRET;
      console.log(
        "[NextAuth Middleware] Using NEXTAUTH_SECRET:",
        NEXTAUTH_SECRET ? "***SET***" : "***NOT SET***"
      );

      if (!NEXTAUTH_SECRET) {
        console.log("[NextAuth Middleware] NEXTAUTH_SECRET not set, skipping decode.");
        return next();
      }

      // Use NextAuth's official decode function - handles JWT, JWE, and all NextAuth formats automatically
      const decoded = await decode({
        token: sessionToken,
        secret: NEXTAUTH_SECRET,
      });
      console.log("[NextAuth Middleware] Decoded session:", decoded);

      if (decoded) {
        // Method 1: Check for direct properties
        if ((decoded as any).accessToken) {
          req.cookies.accessToken = (decoded as any).accessToken;
          console.log("[NextAuth Middleware] Found accessToken:", (decoded as any).accessToken);
        }

        if ((decoded as any).refreshToken) {
          req.cookies.refreshToken = (decoded as any).refreshToken;
          console.log("[NextAuth Middleware] Found refreshToken:", (decoded as any).refreshToken);
        }

        if ((decoded as any).account) {
          req.userAccount = (decoded as any).account;
          console.log("[NextAuth Middleware] Found account:", (decoded as any).account);
        }

        // Method 2: Check if tokens are nested in user object
        if ((decoded as any).user) {
          if ((decoded as any).user.accessToken) {
            req.cookies.accessToken = (decoded as any).user.accessToken;
            console.log(
              "[NextAuth Middleware] Found user.accessToken:",
              (decoded as any).user.accessToken
            );
          }
          if ((decoded as any).user.refreshToken) {
            req.cookies.refreshToken = (decoded as any).user.refreshToken;
            console.log(
              "[NextAuth Middleware] Found user.refreshToken:",
              (decoded as any).user.refreshToken
            );
          }
          if ((decoded as any).user.account) {
            req.userAccount = (decoded as any).user.account;
            console.log("[NextAuth Middleware] Found user.account:", (decoded as any).user.account);
          }
        }

        // Method 3: Use standard NextAuth properties as fallback to create user account
        if (!req.userAccount && ((decoded as any).sub || (decoded as any).email)) {
          req.userAccount = {
            id: (decoded as any).sub,
            email: (decoded as any).email,
            name: (decoded as any).name,
            picture: (decoded as any).picture,
            iat: (decoded as any).iat,
            exp: (decoded as any).exp,
            jti: (decoded as any).jti,
          };
          console.log("[NextAuth Middleware] Built fallback userAccount:", req.userAccount);
        }

        // Mark this as a NextAuth request
        req.isNextAuthRequest = true;
        console.log("[NextAuth Middleware] Marked as NextAuth request.");

        // Store the decoded session for potential use in other middlewares
        req.cookies.decodedNextAuthSession = decoded;
        console.log("[NextAuth Middleware] Stored decoded session in req.cookies.");
      }
    } catch (error) {
      console.log("[NextAuth Middleware] Error decoding session token:", error);
      // Don't throw error, just continue without NextAuth data - allows fallback to normal authentication
    }
  }

  next();
};
