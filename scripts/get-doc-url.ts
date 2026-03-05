import prisma from "../src/prismaClient.js";
import { getFileSignedUrl } from "../src/services/files/signedUrlService.js";

async function main() {
  const doc = await prisma.studentDocument.findFirst({
    where: { id: "02b5c6c0-ef55-4d33-aafc-027a335ecd1f" },
    include: { pdf_file: true },
  });

  if (doc?.pdf_file_id) {
    const presignedUrl = await getFileSignedUrl(doc.pdf_file_id, 3600);
    console.log("Presigned URL:", presignedUrl);
  }
}

main().finally(() => prisma.$disconnect());
