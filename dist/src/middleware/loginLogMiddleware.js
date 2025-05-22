import asyncHandler from "express-async-handler";
import useragent from "useragent";
import geoip from "geoip-lite";
import prisma from "../prismaClient.js";
import bcrypt from "bcrypt";
import { logger } from "../utils/logger.js";
import crypto from "crypto";
const isPrivateIP = (ip) => ip.startsWith("10.") ||
    ip.startsWith("172.") ||
    ip.startsWith("192.168.") ||
    ip === "::1" ||
    ip === "127.0.0.1";
const loginLogMiddleware = asyncHandler(async (req, res, next) => {
    const forwardedFor = req.headers["x-forwarded-for"];
    let clientIp = "unknown";
    if (forwardedFor) {
        const ipList = typeof forwardedFor === "string"
            ? forwardedFor.split(",")
            : forwardedFor;
        clientIp =
            ipList.find((ip) => !isPrivateIP(ip.trim()))?.trim() ||
                ipList[0].trim();
    }
    else {
        clientIp = req.ip || "unknown";
    }
    const isLocalhost = clientIp === "::1" || clientIp === "127.0.0.1";
    const userAgentHeader = req.headers["user-agent"] || "";
    const isAxios = userAgentHeader.includes("axios") ||
        userAgentHeader.includes("BA-Business-Manager");
    const agent = useragent.parse(userAgentHeader);
    const geo = isLocalhost
        ? null
        : clientIp !== "unknown"
            ? geoip.lookup(clientIp)
            : null;
    // Generate unique device_id (hash of IP + User-Agent)
    const deviceIdHash = crypto
        .createHash("sha256")
        .update(clientIp + userAgentHeader)
        .digest("hex");
    logger.debug("Login log data", {
        clientIp,
        forwardedFor,
        reqIp: req.ip,
        userAgent: userAgentHeader,
        isAxios,
        deviceIdHash,
        agent: {
            device: agent.device.toString(),
            browser: agent.toAgent(),
            os: agent.os.toString(),
        },
        geo,
    });
    res.on("finish", async () => {
        if (res.statusCode === 200 && req.user?.id) {
            const user_id = req.user.id;
            const hashedIp = clientIp !== "unknown" ? await bcrypt.hash(clientIp, 10) : "unknown";
            // Create LoginLog
            await prisma.loginLog.create({
                data: {
                    user_id,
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
            // Upsert DeviceSession
            await prisma.deviceSession.upsert({
                where: { user_id_device_id: { user_id, device_id: deviceIdHash } },
                update: {
                    last_login_at: new Date(),
                    city: geo?.city || null,
                    country: geo?.country || null,
                },
                create: {
                    user_id,
                    device_id: deviceIdHash,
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