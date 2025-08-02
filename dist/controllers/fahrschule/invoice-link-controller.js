import { getPdfLinkService } from "../../services/db/fahrschule/pdf-link-service.js";
// Controller to get signed invoice PDF link
export async function getPdfLinkController(req, res) {
    try {
        const { id } = req.params;
        if (!id) {
            return res.status(400).json({ error: "Invoice ID is required" });
        }
        const link = await getPdfLinkService(id);
        return res.status(200).json({ link });
    }
    catch (error) {
        return res.status(404).json({ error: error.message });
    }
}
//# sourceMappingURL=invoice-link-controller.js.map