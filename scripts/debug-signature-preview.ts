import { PrismaClient } from "@prisma/client";
import { jsonToTipTapDocument, processTipTapTemplate } from "../src/utils/tiptap-utils.js";
import axios from "axios";

const prisma = new PrismaClient();

async function imageUrlToBase64(url: string): Promise<string | null> {
  try {
    const response = await axios.get(url, {
      responseType: "arraybuffer",
      timeout: 10000,
      maxContentLength: 5 * 1024 * 1024,
    });
    const buffer = Buffer.from(response.data, "binary");
    const contentType = response.headers["content-type"] || "image/png";
    const base64 = buffer.toString("base64");
    return `data:${contentType};base64,${base64}`;
  } catch (error: any) {
    console.error(`Failed to convert image URL to base64: ${error.message}`);
    return null;
  }
}

async function main() {
  // 1. Check layout config
  const layoutConfig = await prisma.documentLayoutConfiguration.findFirst({
    include: { signature_file: true },
  });

  console.log("=== Layout Config Check ===");
  console.log("signature_file_id:", layoutConfig?.signature_file_id);
  console.log("signature_file?.url:", layoutConfig?.signature_file?.url);

  // 2. Test the signature URL conversion
  if (layoutConfig?.signature_file_id) {
    console.log("\n=== Testing Base64 Conversion with Presigned URL ===");

    // Import the getFileSignedUrl function
    const { getFileSignedUrl } = await import("../src/services/files/signedUrlService.js");

    const presignedUrl = await getFileSignedUrl(layoutConfig.signature_file_id, 3600);
    console.log("Presigned URL generated:", presignedUrl.substring(0, 80) + "...");

    const base64 = await imageUrlToBase64(presignedUrl);
    if (base64) {
      console.log("✅ Base64 conversion SUCCESS");
      console.log("Data URI starts with:", base64.substring(0, 50) + "...");
    } else {
      console.log("❌ Base64 conversion FAILED");
    }
  }

  // 3. Get template and render
  const template = await prisma.documentTemplate.findFirst({
    where: { document_type: "CONSENT_FORM", archived_at: null },
    include: { template_versions: { where: { is_active: true }, take: 1 } },
  });

  const templateContent = template?.template_versions[0]?.template_content;
  const sampleData = {
    branch: { city: "München", owner_name: "Hans Becker" },
    student: { is_minor: true, first_name: "Sophie", last_name: "Weber" },
    document: { generated_date: "2025-01-14" },
  };

  const tipTapDoc = jsonToTipTapDocument(templateContent);
  let renderedContent = processTipTapTemplate(tipTapDoc, sampleData);

  console.log("\n=== Rendered HTML Check ===");
  console.log(
    'Contains data-type="drivingSchool":',
    renderedContent.includes('data-type="drivingSchool"')
  );

  // 4. Test the regex replacement (same as document-service.ts)
  if (
    layoutConfig?.signature_file_id &&
    layoutConfig?.signature_file?.url &&
    renderedContent.includes('data-type="drivingSchool"')
  ) {
    console.log("\n=== Testing Regex Replacement ===");

    const signatureBase64 = await imageUrlToBase64(layoutConfig.signature_file.url);
    const signatureUrl = signatureBase64 || layoutConfig.signature_file.url;

    const placeholderRegex =
      /<div[^>]*class="signature-placeholder"[^>]*data-type="drivingSchool"[^>]*>.*?<div class="signature-label"[^>]*>.*?<\/div>\s*<\/div>/gis;

    const matches = renderedContent.match(placeholderRegex);
    console.log("Regex matches found:", matches?.length || 0);

    if (matches) {
      console.log("First match:", matches[0].substring(0, 150) + "...");
    } else {
      // Check what the actual drivingSchool placeholder looks like
      const dsMatch = renderedContent.match(
        /<div[^>]*data-type="drivingSchool"[^>]*>[\s\S]*?<\/div>\s*<\/div>/
      );
      if (dsMatch) {
        console.log("\nActual drivingSchool placeholder:");
        console.log(dsMatch[0]);
      }
    }
  }

  await prisma.$disconnect();
}

main().catch(console.error);
