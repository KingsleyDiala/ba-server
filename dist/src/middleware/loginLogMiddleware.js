import asyncHandler from "express-async-handler";
import useragent from "useragent";
import requestIp from "request-ip";
import geoip from "geoip-lite";
import prisma from "../prismaClient.js";
import bcrypt from "bcrypt";
import { logger } from "../../src/utils/logger.js";
const loginLogMiddleware = asyncHandler(async (req, res, next) => {
    const clientIp = requestIp.getClientIp(req) || "unknown";
    const isLocalhost = clientIp === "::1" || clientIp === "127.0.0.1";
    const agent = useragent.parse(req.headers["user-agent"] || "");
    const geo = isLocalhost ? null : clientIp ? geoip.lookup(clientIp) : null;
    // Debug logging for troubleshooting
    logger.debug("Login log data", {
        clientIp,
        userAgent: req.headers["user-agent"],
        agent: {
            device: agent.device.toString(),
            browser: agent.toAgent(),
            os: agent.os.toString(),
        },
        geo,
    });
    res.on("finish", async () => {
        if (res.statusCode === 200 && req.user?.id) {
            const userId = req.user.id;
            const hashedIp = clientIp !== "unknown" ? await bcrypt.hash(clientIp, 10) : "unknown";
            await prisma.loginLog.create({
                data: {
                    user_id: userId,
                    ip_address: isLocalhost ? "localhost" : hashedIp,
                    device: agent.device.toString() || "Unknown Device",
                    browser: agent.toAgent() || "Unknown Browser",
                    os: agent.os.toString() || "Unknown OS",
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