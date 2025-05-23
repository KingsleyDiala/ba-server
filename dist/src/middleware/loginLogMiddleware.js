import asyncHandler from "express-async-handler";
import useragent from "useragent";
import geoip from "geoip-lite";
import prisma from "../prismaClient.js";
import bcrypt from "bcrypt";
import crypto from "crypto";
import { logger } from "../utils/logger.js";
const isPrivateIP = (ip) => ip.startsWith("10.") ||
    ip.startsWith("172.") ||
    ip.startsWith("192.168.") ||
    ip === "::1" ||
    ip === "127.0.0.1";
const loginLogMiddleware = asyncHandler(async (req, res, next) => {
    // Try multiple IP headers
    const ipSources = {
        trueClientIp: req.headers["true-client-ip"]?.toString(),
        forwardedFor: req.headers["x-forwarded-for"],
        cfConnectingIp: req.headers["cf-connecting-ip"]?.toString(),
        reqIp: req.ip,
    };
    let clientIp = "unknown";
    if (ipSources.trueClientIp && !isPrivateIP(ipSources.trueClientIp)) {
        clientIp = ipSources.trueClientIp;
    }
    else if (ipSources.cfConnectingIp &&
        !isPrivateIP(ipSources.cfConnectingIp)) {
        clientIp = ipSources.cfConnectingIp;
    }
    else if (ipSources.forwardedFor) {
        const ipList = typeof ipSources.forwardedFor === "string"
            ? ipSources.forwardedFor.split(",")
            : ipSources.forwardedFor;
        clientIp =
            ipList.find((ip) => !isPrivateIP(ip.trim()))?.trim() ||
                ipList[0].trim();
    }
    else if (ipSources.reqIp && !isPrivateIP(ipSources.reqIp)) {
        clientIp = ipSources.reqIp;
    }
    const isLocalhost = clientIp === "::1" || clientIp === "127.0.0.1";
    // Use X-Client-User-Agent
    const userAgentHeader = req.headers["x-client-user-agent"] || req.headers["user-agent"] || "";
    const isAxios = userAgentHeader.includes("axios") ||
        userAgentHeader.includes("BA-Business-Manager");
    const agent = useragent.parse(userAgentHeader);
    const geo = isLocalhost
        ? null
        : clientIp !== "unknown"
            ? geoip.lookup(clientIp)
            : null;
    const deviceIdHash = crypto
        .createHash("sha256")
        .update(clientIp + userAgentHeader)
        .digest("hex");
    logger.debug("Login log data", {
        clientIp,
        ipSources,
        allHeaders: req.headers,
        userAgent: userAgentHeader,
        xClientUserAgent: req.headers["x-client-user-agent"],
        isAxios,
        deviceIdHash,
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
                    device: isAxios
                        ? "API Client"
                        : agent.device.toString() || "Unknown Device",
                    browser: isAxios ? "Axios" : agent.toAgent() || "Unknown Browser",
                    os: isAxios ? "Unknown OS" : agent.os.toString() || "Unknown OS",
                    city: geo?.city || null,
                    country: geo?.country || null,
                },
            });
            await prisma.deviceSession.upsert({
                where: {
                    user_id_device_id: { user_id: userId, device_id: deviceIdHash },
                },
                update: {
                    last_login_at: new Date(),
                    city: geo?.city || null,
                    country: geo?.country || null,
                },
                create: {
                    user_id: userId,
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