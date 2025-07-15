import prisma from "../../../prismaClient.js";
import { BadRequestError } from "../../../middleware/appError.js";
export async function createFeaturedImageService({ file_id, }) {
    if (!file_id)
        throw new BadRequestError("file_id is required");
    return prisma.featuredImage.create({ data: { file_id } });
}
export async function getFeaturedImageService(id) {
    return prisma.featuredImage.findUnique({
        where: { id },
        include: { file: true },
    });
}
export async function listFeaturedImagesService() {
    return prisma.featuredImage.findMany({ include: { file: true } });
}
export async function updateFeaturedImageService(id, file_id) {
    return prisma.featuredImage.update({ where: { id }, data: { file_id } });
}
export async function deleteFeaturedImageService(id) {
    return prisma.featuredImage.delete({ where: { id } });
}
//# sourceMappingURL=featured-image-service.js.map