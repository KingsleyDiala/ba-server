import { BadRequestError } from "../../../../src/middleware/appError.js";
import prisma from "../../../../src/prismaClient.js";
// SAVE UPLOADED IMAGE METADATA TO DB
async function createImageService(payload) {
    if (!payload)
        throw new BadRequestError("Provide image metadata");
    const image = await prisma.image.create({
        data: {
            file_name: payload.file_name,
            file_size: payload.file_size,
            file_type: payload.file_type,
            url: payload.url,
            app_url: payload.app_url,
            file_hash: payload.file_hash,
        },
    });
    return image;
}
export { createImageService };
//# sourceMappingURL=upload.js.map