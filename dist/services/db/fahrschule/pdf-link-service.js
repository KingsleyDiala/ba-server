import prisma from "../../../prismaClient.js";
import { NotFoundError } from "../../../middleware/appError.js";
// Service to get signed invoice PDF link
// Service to get PDF link for invoice
async function getPdfUrlService(id) {
    const invoice = await prisma.trainingInvoice.findUnique({
        where: { id },
        include: { file: true },
    });
    if (!invoice?.file || !invoice.file.url) {
        throw new NotFoundError("No PDF file found for this invoice.");
    }
    return invoice.file.url;
}
export { getPdfUrlService };
//# sourceMappingURL=pdf-link-service.js.map