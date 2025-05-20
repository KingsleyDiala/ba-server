import asyncHandler from "express-async-handler";
import useragent from "useragent";
import requestIp from "request-ip";
import geoip from "geoip-lite";
import prisma from "../prismaClient.js";
import bcrypt from "bcrypt";
import { logger } from "../utils/logger.js";
const loginLogMiddleware = asyncHandler(async (req, res, next) => {
    // Get client IP, prioritizing X-Forwarded-For for proxies
    const forwardedFor = req.headers["x-forwarded-for"];
    const clientIp = (typeof forwardedFor === "string"
        ? forwardedFor.split(",")[0]
        : forwardedFor?.[0]) ||
        requestIp.getClientIp(req) ||
        "unknown";
    const isLocalhost = clientIp === "::1" || clientIp === "127.0.0.1";
    // Parse User-Agent with fallback
    const userAgentHeader = req.headers["user-agent"] || "";
    const isAxios = userAgentHeader.includes("axios");
    const agent = useragent.parse(userAgentHeader);
    // Get geolocation, skip for localhost
    const geo = isLocalhost
        ? null
        : clientIp !== "unknown"
            ? geoip.lookup(clientIp)
            : null;
    // Debug logging
    logger.debug("Login log data", {
        clientIp,
        forwardedFor: req.headers["x-forwarded-for"],
        userAgent: userAgentHeader,
        isAxios,
        agent: {
            device: agent.device.toString(),
            browser: agent.toAgent(),
            os: agent.os.toString(),
        },
        geo,
    });
    res.on("finish", async () => {
        if (!isLocalhost && res.statusCode === 200 && req.user?.id) {
            const userId = req.user.id;
            const hashedIp = clientIp !== "unknown" ? await bcrypt.hash(clientIp, 10) : "unknown";
            await prisma.loginLog.create({
                data: {
                    user_id: userId,
                    ip_address: isLocalhost ? "localhost" : hashedIp,
                    device: isAxios
                        ? "API Client"
                        : agent.device.toString() || "Unknown Device",
                    browser: isAxios ? "Axios" : agent.toAgent() || "Unknown Browser",
                    os: isAxios ? "Unknown OS" : agent.os.toString() || "Unknown OS",
                    city: geo?.city || null,
                    country: geo?.country || null,
                },
            });
        }
    });
    next();
});
export default loginLogMiddleware;
//# sourceMappingURL=loginLogMiddleware.js.map