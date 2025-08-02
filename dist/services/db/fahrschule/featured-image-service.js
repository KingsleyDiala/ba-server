import prisma from "../../../prismaClient.js";
import { BadRequestError } from "../../../middleware/appError.js";
export async function createFeaturedImageService({ file_id }, tx) {
    if (!file_id)
        throw new BadRequestError("file_id is required");
    const client = tx || prisma;
    return client.featuredImage.create({ data: { file_id } });
}
export async function getFeaturedImageService(id, tx) {
    const client = tx || prisma;
    return client.featuredImage.findUnique({
        where: { id },
        include: { file: true },
    });
}
export async function listFeaturedImagesService(tx) {
    const client = tx || prisma;
    return client.featuredImage.findMany({ include: { file: true } });
}
export async function updateFeaturedImageService(id, file_id, tx) {
    const client = tx || prisma;
    return client.featuredImage.update({ where: { id }, data: { file_id } });
}
export async function deleteFeaturedImageService(id, tx) {
    const client = tx || prisma;
    return client.featuredImage.delete({ where: { id } });
}
//# sourceMappingURL=featured-image-service.js.map