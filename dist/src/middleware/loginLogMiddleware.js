import asyncHandler from "express-async-handler";
import useragent from "useragent";
import requestIp from "request-ip";
import geoip from "geoip-lite";
import prisma from "../prismaClient.js";
import bcrypt from "bcrypt";
const loginLogMiddleware = asyncHandler(async (req, res, next) => {
    // Store data for logging after response
    const clientIp = requestIp.getClientIp(req);
    const agent = useragent.parse(req.headers["user-agent"]);
    const geo = clientIp ? geoip.lookup(clientIp) : null;
    res.on("finish", async () => {
        if (res.statusCode === 200 && req.user?.id) {
            const userId = req.user.id;
            const hashedIp = clientIp ? await bcrypt.hash(clientIp, 10) : "unknown";
            await prisma.loginLog.create({
                data: {
                    user_id: userId,
                    ip_address: hashedIp,
                    device: agent.device.toString(),
                    browser: agent.toAgent(),
                    os: agent.os.toString(),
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