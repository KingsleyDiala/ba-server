/**
 * Test Invoice Email Script
 * Tests sending an invoice email with PDF attachment
 *
 * Usage: npx tsx src/scripts/test-invoice-email.ts
 */

import { Resend } from "resend";
import { env } from "../config/env.js";
import { getRecipientEmail } from "../utils/email-utils.js";
import {
  invoiceEmail,
  invoiceEmailPlainText,
  getEmailCompanyData,
} from "../templates/email/index.js";

// Initialize Resend
const resend = new Resend(env.RESEND_API_KEY);

// Create a simple test PDF (minimal valid PDF)
function createTestPDF(): Buffer {
  const pdfContent = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << >> >>
endobj
4 0 obj
<< /Length 44 >>
stream
BT
/F1 12 Tf
100 700 Td
(Test Invoice PDF) Tj
ET
endstream
endobj
xref
0 5
0000000000 65535 f
0000000009 00000 n
0000000058 00000 n
0000000115 00000 n
0000000214 00000 n
trailer
<< /Size 5 /Root 1 0 R >>
startxref
307
%%EOF`;

  return Buffer.from(pdfContent);
}

async function main(): Promise<void> {
  console.log("=".repeat(60));
  console.log("🧪 Invoice Email Test");
  console.log("=".repeat(60));

  const targetEmail = getRecipientEmail("test@example.com");
  console.log(`\n🎯 Target email: ${targetEmail}`);
  console.log(`📤 From: ${env.RESEND_FROM_EMAIL}`);

  // Get company data
  const company = await getEmailCompanyData();
  console.log(`\n🏢 Company: ${company.companyName}`);
  console.log(`🖼️ Logo URL: ${company.companyLogo || "Not set"}`);

  // Test data
  const invoiceNumber = "TEST-2025-00001";
  const testData = {
    recipientName: "Test Kunde",
    invoiceNumber,
    totalAmount: "150.00",
    dueDate: "15.02.2025",
    branchName: company.companyName || "Fahrschule Test",
  };

  // Generate email content
  const html = invoiceEmail(testData, company);
  const text = invoiceEmailPlainText(testData, company);

  // Create test PDF
  const pdfBuffer = createTestPDF();
  console.log(`\n📄 PDF Buffer size: ${pdfBuffer.length} bytes`);
  console.log(`📄 PDF Buffer type: ${pdfBuffer.constructor.name}`);

  // Test 1: Send without attachment
  console.log("\n\n📧 Test 1: Sending invoice email WITHOUT PDF attachment...");
  try {
    const result1 = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: targetEmail,
      subject: `[TEST 1] Rechnung ${invoiceNumber} - OHNE PDF`,
      html,
      text,
    });

    if (result1.error) {
      console.error("❌ Test 1 Failed:", result1.error);
    } else {
      console.log(`✅ Test 1 Success! Email ID: ${result1.data?.id}`);
    }
  } catch (error) {
    console.error("❌ Test 1 Error:", error);
  }

  // Wait a bit
  await new Promise(r => setTimeout(r, 1000));

  // Test 2: Send with Buffer attachment
  console.log("\n📧 Test 2: Sending invoice email WITH PDF attachment (Buffer)...");
  try {
    const result2 = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: targetEmail,
      subject: `[TEST 2] Rechnung ${invoiceNumber} - MIT PDF (Buffer)`,
      html,
      text,
      attachments: [
        {
          content: pdfBuffer,
          filename: `${invoiceNumber}.pdf`,
        },
      ],
    });

    if (result2.error) {
      console.error("❌ Test 2 Failed:", result2.error);
    } else {
      console.log(`✅ Test 2 Success! Email ID: ${result2.data?.id}`);
    }
  } catch (error) {
    console.error("❌ Test 2 Error:", error);
  }

  // Wait a bit
  await new Promise(r => setTimeout(r, 1000));

  // Test 3: Send with base64 attachment
  console.log("\n📧 Test 3: Sending invoice email WITH PDF attachment (Base64)...");
  try {
    const result3 = await resend.emails.send({
      from: env.RESEND_FROM_EMAIL,
      to: targetEmail,
      subject: `[TEST 3] Rechnung ${invoiceNumber} - MIT PDF (Base64)`,
      html,
      text,
      attachments: [
        {
          content: pdfBuffer.toString("base64"),
          filename: `${invoiceNumber}.pdf`,
        },
      ],
    });

    if (result3.error) {
      console.error("❌ Test 3 Failed:", result3.error);
    } else {
      console.log(`✅ Test 3 Success! Email ID: ${result3.data?.id}`);
    }
  } catch (error) {
    console.error("❌ Test 3 Error:", error);
  }

  console.log("\n" + "=".repeat(60));
  console.log("✨ Done! Check your inbox for all 3 test emails.");
  console.log("Compare which attachments work properly.");
  console.log("=".repeat(60));
}

main().catch(console.error);
