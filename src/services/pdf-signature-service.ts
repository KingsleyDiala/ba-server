import { PDFDocument, rgb, StandardFonts, PDFImage, PDFPage } from "pdf-lib";
import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { env } from "../config/env.js";
import prisma from "../prismaClient.js";
import { TipTapDocument, TipTapNode } from "../utils/tiptap-utils.js";

// S3 client configuration
const s3Client = new S3Client({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID ?? "",
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY ?? "",
  },
});

// Default signature configuration
const DEFAULT_SIGNATURE_CONFIG = {
  width: 150,
  height: 75,
  marginRight: 50,
  marginBottom: 100,
  fontSize: 9,
  textColor: rgb(0.4, 0.4, 0.4),
  borderColor: rgb(0.7, 0.7, 0.7),
  addBorder: false,
  addDate: true,
};

/**
 * Signature placeholder information extracted from TipTap JSON
 */
interface SignaturePlaceholder {
  type: string;
  width: number;
  height: number;
  label?: string;
}

/**
 * Signature position in PDF
 */
interface SignaturePosition {
  page: PDFPage;
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Fetch file from S3
 */
async function fetchFileFromS3(file: { bucket: string; file_name: string }): Promise<Buffer> {
  const command = new GetObjectCommand({
    Bucket: file.bucket,
    Key: file.file_name,
  });

  const response = await s3Client.send(command);

  if (!response.Body) {
    throw new Error("Failed to fetch file from S3: No response body");
  }

  const buffer = await response.Body.transformToByteArray();
  return Buffer.from(buffer);
}

/**
 * Recursively search for signature placeholder nodes in TipTap JSON
 */
function findSignaturePlaceholderInTipTap(
  node: TipTapDocument | TipTapNode,
  signatureType: string = "student"
): SignaturePlaceholder | null {
  // Check if this node is a signature placeholder
  if (node.type === "signaturePlaceholder") {
    const attrs = node.attrs || {};

    // Match the signature type if specified
    if (attrs.type && attrs.type !== signatureType) {
      return null;
    }

    return {
      type: attrs.type || "student",
      width: attrs.width || DEFAULT_SIGNATURE_CONFIG.width,
      height: attrs.height || DEFAULT_SIGNATURE_CONFIG.height,
      label: attrs.label,
    };
  }

  // Recursively search in content
  if (node.content && Array.isArray(node.content)) {
    for (const childNode of node.content) {
      const found = findSignaturePlaceholderInTipTap(childNode, signatureType);
      if (found) {
        return found;
      }
    }
  }

  return null;
}

/**
 * Find signature placeholder text in PDF by searching for common patterns
 * This looks for the visual representation that was rendered from the placeholder
 */
async function findSignaturePlaceholderInPDF(
  pdfDoc: PDFDocument
): Promise<Omit<SignaturePosition, "width" | "height"> | null> {
  const pages = pdfDoc.getPages();

  // Search from last page backwards (signatures usually at the end)
  for (let i = pages.length - 1; i >= 0; i--) {
    const page = pages[i];

    try {
      // Note: pdf-lib doesn't have built-in text extraction
      // We'll use a simpler approach: look for the placeholder on the last page
      // and use a reasonable position

      // For now, return a position on the last page
      // The actual text extraction would require additional libraries like pdf-parse
      // But since we're replacing the entire PDF, we can use a heuristic approach

      const { width: pageWidth } = page.getSize();

      // Check if this is likely the signature page (last page or second to last)
      if (i >= pages.length - 2) {
        return {
          page,
          pageIndex: i,
          x: pageWidth - DEFAULT_SIGNATURE_CONFIG.width - DEFAULT_SIGNATURE_CONFIG.marginRight,
          y: DEFAULT_SIGNATURE_CONFIG.marginBottom,
        };
      }
    } catch (_error) {
      console.warn(`Could not process page ${i} for signature detection`);
    }
  }

  return null;
}

/**
 * Calculate default signature position (bottom-right of last page)
 */
function getDefaultSignaturePosition(
  pdfDoc: PDFDocument
): Omit<SignaturePosition, "width" | "height"> {
  const pages = pdfDoc.getPages();
  const lastPage = pages[pages.length - 1];
  const { width: pageWidth } = lastPage.getSize();

  return {
    page: lastPage,
    pageIndex: pages.length - 1,
    x: pageWidth - DEFAULT_SIGNATURE_CONFIG.width - DEFAULT_SIGNATURE_CONFIG.marginRight,
    y: DEFAULT_SIGNATURE_CONFIG.marginBottom,
  };
}

/**
 * Embed signature image in PDF
 */
async function embedSignatureImage(
  pdfDoc: PDFDocument,
  signatureBytes: Buffer,
  signatureMimetype: string
): Promise<PDFImage> {
  if (signatureMimetype === "image/png") {
    return await pdfDoc.embedPng(signatureBytes);
  } else if (signatureMimetype.includes("jpeg") || signatureMimetype.includes("jpg")) {
    return await pdfDoc.embedJpg(signatureBytes);
  } else {
    throw new Error("Signature must be PNG or JPEG format. Received: " + signatureMimetype);
  }
}

/**
 * Draw signature and metadata on PDF page
 */
async function drawSignatureOnPage(
  page: PDFPage,
  signatureImage: PDFImage,
  position: SignaturePosition,
  options: {
    addBorder?: boolean;
    addDate?: boolean;
    dateText?: string;
  } = {}
): Promise<void> {
  const {
    addBorder = DEFAULT_SIGNATURE_CONFIG.addBorder,
    addDate = DEFAULT_SIGNATURE_CONFIG.addDate,
    dateText = `Signed: ${new Date().toLocaleDateString("de-DE")}`,
  } = options;

  // Draw signature image
  page.drawImage(signatureImage, {
    x: position.x,
    y: position.y,
    width: position.width,
    height: position.height,
  });

  // Draw border if enabled
  if (addBorder) {
    page.drawRectangle({
      x: position.x - 2,
      y: position.y - 2,
      width: position.width + 4,
      height: position.height + 4,
      borderColor: DEFAULT_SIGNATURE_CONFIG.borderColor,
      borderWidth: 1,
    });
  }

  // Draw date below signature
  if (addDate) {
    const font = await page.doc.embedFont(StandardFonts.Helvetica);
    const textWidth = font.widthOfTextAtSize(dateText, DEFAULT_SIGNATURE_CONFIG.fontSize);

    page.drawText(dateText, {
      x: position.x + (position.width - textWidth) / 2,
      y: position.y - 15,
      size: DEFAULT_SIGNATURE_CONFIG.fontSize,
      font,
      color: DEFAULT_SIGNATURE_CONFIG.textColor,
    });
  }
}

/**
 * Main function: Embed signature in PDF and replace the original file
 *
 * @param pdfFileId - ID of the PDF file in the database
 * @param signatureFileId - ID of the signature image file in the database
 * @param documentId - ID of the student document (to access template for placeholder detection)
 * @param signatureType - Type of signature to embed (default: 'student')
 */
export async function embedSignatureInPDF(
  pdfFileId: string,
  signatureFileId: string,
  documentId: string,
  signatureType: string = "student"
): Promise<void> {
  // 1. Fetch document to access template
  const document = await prisma.studentDocument.findUnique({
    where: { id: documentId },
    include: { template: true },
  });

  if (!document) {
    throw new Error(`Document not found: ${documentId}`);
  }

  // 2. Fetch PDF file from database and S3
  const pdfFile = await prisma.file.findUnique({
    where: { id: pdfFileId },
  });

  if (!pdfFile) {
    throw new Error(`PDF file not found: ${pdfFileId}`);
  }

  const pdfBytes = await fetchFileFromS3(pdfFile);

  // 3. Fetch signature image from database and S3
  const signatureFile = await prisma.file.findUnique({
    where: { id: signatureFileId },
  });

  if (!signatureFile) {
    throw new Error(`Signature file not found: ${signatureFileId}`);
  }

  const signatureBytes = await fetchFileFromS3(signatureFile);

  // 4. Load PDF document
  const pdfDoc = await PDFDocument.load(pdfBytes);

  // 5. Embed signature image
  const signatureImage = await embedSignatureImage(pdfDoc, signatureBytes, signatureFile.type);

  // 6. Find signature placeholder in template
  const templateContent = document.template.template_content as unknown as TipTapDocument;
  const placeholder = findSignaturePlaceholderInTipTap(templateContent, signatureType);

  // 7. Determine signature position
  let position: Omit<SignaturePosition, "width" | "height">;

  if (placeholder) {
    // Try to find placeholder in PDF
    const foundPosition = await findSignaturePlaceholderInPDF(pdfDoc);
    position = foundPosition || getDefaultSignaturePosition(pdfDoc);
  } else {
    // No placeholder found, use default position
    console.warn(
      `No signature placeholder found in template for document ${documentId}, using default position`
    );
    position = getDefaultSignaturePosition(pdfDoc);
  }

  // 8. Create full position with dimensions
  const fullPosition: SignaturePosition = {
    ...position,
    width: placeholder?.width || DEFAULT_SIGNATURE_CONFIG.width,
    height: placeholder?.height || DEFAULT_SIGNATURE_CONFIG.height,
  };

  // 9. Draw signature on PDF
  await drawSignatureOnPage(position.page, signatureImage, fullPosition, {
    addBorder: DEFAULT_SIGNATURE_CONFIG.addBorder,
    addDate: DEFAULT_SIGNATURE_CONFIG.addDate,
  });

  // 10. Save modified PDF
  const signedPdfBytes = await pdfDoc.save();

  // 11. Upload to S3 (REPLACE the original file)
  const uploadCommand = new PutObjectCommand({
    Bucket: pdfFile.bucket,
    Key: pdfFile.file_name, // Same filename - replaces original!
    Body: Buffer.from(signedPdfBytes),
    ContentType: "application/pdf",
  });

  await s3Client.send(uploadCommand);

  // 12. Update file size in database
  await prisma.file.update({
    where: { id: pdfFileId },
    data: {
      size: signedPdfBytes.length,
      updated_at: new Date(),
    },
  });
}

/**
 * Check if a template contains signature placeholder
 */
export function hasSignaturePlaceholder(
  templateContent: TipTapDocument,
  signatureType?: string
): boolean {
  return findSignaturePlaceholderInTipTap(templateContent, signatureType) !== null;
}

/**
 * Get all signature placeholders from a template
 */
export function getAllSignaturePlaceholders(
  templateContent: TipTapDocument
): SignaturePlaceholder[] {
  const placeholders: SignaturePlaceholder[] = [];

  function traverse(node: TipTapDocument | TipTapNode) {
    if (node.type === "signaturePlaceholder") {
      const attrs = node.attrs || {};
      placeholders.push({
        type: attrs.type || "student",
        width: attrs.width || DEFAULT_SIGNATURE_CONFIG.width,
        height: attrs.height || DEFAULT_SIGNATURE_CONFIG.height,
        label: attrs.label,
      });
    }

    if (node.content && Array.isArray(node.content)) {
      for (const childNode of node.content) {
        traverse(childNode);
      }
    }
  }

  traverse(templateContent);
  return placeholders;
}

/**
 * Embed school signature in a preview PDF buffer
 * This function searches for driving school signature placeholders (data-type="drivingSchool")
 * and embeds the school signature image if one is configured
 *
 * @param pdfBuffer - The PDF buffer to modify
 * @param signatureFileId - ID of the school signature file
 * @param htmlContent - The HTML content that was used to generate the PDF (to find placeholder position)
 * @returns Modified PDF buffer with school signature embedded
 */
export async function embedSchoolSignatureInPreview(
  pdfBuffer: Buffer,
  signatureFileId: string,
  htmlContent?: string
): Promise<Buffer> {
  try {
    // Fetch signature file from database
    const signatureFile = await prisma.file.findUnique({
      where: { id: signatureFileId },
    });

    if (!signatureFile) {
      console.warn(`School signature file not found: ${signatureFileId}`);
      return pdfBuffer;
    }

    // Fetch signature image from S3
    const signatureBytes = await fetchFileFromS3(signatureFile);

    // Load PDF document
    const pdfDoc = await PDFDocument.load(pdfBuffer);

    // Embed signature image
    const signatureImage = await embedSignatureImage(pdfDoc, signatureBytes, signatureFile.type);

    // Extract width and height from HTML placeholder if available
    let signatureWidth = DEFAULT_SIGNATURE_CONFIG.width;
    let signatureHeight = DEFAULT_SIGNATURE_CONFIG.height;

    if (htmlContent) {
      // Try to extract dimensions from the HTML placeholder
      const widthMatch = htmlContent.match(/data-type="drivingSchool"[^>]*data-width="(\d+)"/);
      const heightMatch = htmlContent.match(/data-type="drivingSchool"[^>]*data-height="(\d+)"/);

      if (widthMatch) {
        signatureWidth = parseInt(widthMatch[1], 10);
      }
      if (heightMatch) {
        signatureHeight = parseInt(heightMatch[1], 10);
      }
    }

    // Since we can't easily extract exact position from PDF without complex parsing,
    // we'll use a heuristic: search for the placeholder div in all pages
    // The placeholder renders as a bordered div, so it should be on the last page
    // where signature placeholders typically appear
    const pages = pdfDoc.getPages();

    // Search from last page backwards (signatures usually at the end)
    let targetPage = pages[pages.length - 1];
    let pageIndex = pages.length - 1;

    // Look for placeholder on last few pages
    for (let i = pages.length - 1; i >= Math.max(0, pages.length - 3); i--) {
      // For now, we'll embed on the last page
      // A more sophisticated approach would parse the PDF content
      targetPage = pages[i];
      pageIndex = i;
      break;
    }

    const { width: pageWidth } = targetPage.getSize();

    // Calculate position - default to bottom-right if we can't determine exact position
    // In a production system, you might use a PDF parsing library to find the exact placeholder position
    const marginRight = DEFAULT_SIGNATURE_CONFIG.marginRight;
    const marginBottom = DEFAULT_SIGNATURE_CONFIG.marginBottom;

    const position: SignaturePosition = {
      page: targetPage,
      pageIndex,
      x: pageWidth - signatureWidth - marginRight,
      y: marginBottom,
      width: signatureWidth,
      height: signatureHeight,
    };

    // Draw signature on the page
    await drawSignatureOnPage(targetPage, signatureImage, position, {
      addBorder: false,
      addDate: false, // School signatures typically don't include dates
    });

    // Return modified PDF as buffer
    const modifiedPdfBytes = await pdfDoc.save();
    return Buffer.from(modifiedPdfBytes);
  } catch (error) {
    console.error("Error embedding school signature in preview:", error);
    // Return original buffer if embedding fails
    return pdfBuffer;
  }
}
