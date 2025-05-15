import prisma from "../../src/prismaClient.js";
// DELETE LOGS OLDER THAN 90 DAYS
import { schedule } from "node-cron";
schedule("0 0 * * *", async () => {
    await prisma.loginLog.deleteMany({
        where: {
            login_at: { lt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) },
        },
    });
});
//# sourceMappingURL=index.js.map