import asyncHandler from "express-async-handler";
import useragent from "useragent";
import requestIp from "request-ip";
import axios from "axios";
import prisma from "../prismaClient.js";
import bcrypt from "bcrypt";
import { logger } from "../utils/logger.js";
const loginLogMiddleware = asyncHandler(async (req, res, next) => {
    // Get client IP from X-Forwarded-For
    const forwardedFor = req.ip ||
        req.headers["cf-connecting-ip"] ||
        req.headers["x-real-ip"] ||
        req.headers["x-forwarded-for"] ||
        req.socket.remoteAddress;
    logger.debug("Ip address => ", req.ip);
    const clientIp = (typeof forwardedFor === "string"
        ? forwardedFor.split(",")[0]
        : forwardedFor?.[0]) ||
        requestIp.getClientIp(req) ||
        "unknown";
    const isLocalhost = clientIp === "::1" || clientIp === "127.0.0.1";
    // Parse User-Agent
    const userAgentHeader = req.headers["user-agent"] || "";
    const isAxios = userAgentHeader.includes("axios") ||
        userAgentHeader.includes("BA-Business-Manager");
    const agent = useragent.parse(userAgentHeader);
    // Get geolocation with ip-api
    let geo = {};
    if (!isLocalhost && clientIp !== "unknown") {
        try {
            const response = await axios.get(`http://ip-api.com/json/${clientIp}`, {
                timeout: 2000,
            });
            geo = response.data;
        }
        catch (error) {
            logger.error("ip-api error", { error });
        }
    }
    logger.debug("Login log data", {
        clientIp,
        forwardedFor,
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
                    city: geo.city || null,
                    country: geo.countryCode || null,
                },
            });
        }
    });
    next();
});
export default loginLogMiddleware;
//# sourceMappingURL=loginLogMiddleware.js.map