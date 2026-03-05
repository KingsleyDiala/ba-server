import prisma from "../src/prismaClient.js";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { writeFileSync } from "fs";
import dotenv from "dotenv";

dotenv.config();

const env = process.env;

const s3Client = new S3Client({
  region: env.AWS_REGION!,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

async function downloadPdf() {
  // Find Thomas Müller's latest COST_ESTIMATE document
  const student = await prisma.student.findFirst({
    where: {
      first_name: "Thomas",
      last_name: "Müller",
    },
  });

  if (!student) {
    console.log("Student not found");
    return;
  }

  const doc = await prisma.studentDocument.findFirst({
    where: {
      student_id: student.id,
      document_type: "COST_ESTIMATE",
    },
    include: {
      pdf_file: true,
    },
    orderBy: { created_at: "desc" },
  });

  if (!doc?.pdf_file) {
    console.log("No PDF file found");
    return;
  }

  console.log("Downloading from bucket:", doc.pdf_file.bucket);
  console.log("File name:", doc.pdf_file.file_name);

  const command = new GetObjectCommand({
    Bucket: doc.pdf_file.bucket,
    Key: doc.pdf_file.file_name,
  });

  const response = await s3Client.send(command);
  const bodyContents = await response.Body?.transformToByteArray();

  if (!bodyContents) {
    console.log("No body contents");
    return;
  }

  const outputPath = "/tmp/kostenvoranschlag-test.pdf";
  writeFileSync(outputPath, bodyContents);
  console.log("PDF downloaded to:", outputPath);
  console.log("File size:", bodyContents.length, "bytes");

  // Check first few bytes to verify PDF header
  const header = Buffer.from(bodyContents.slice(0, 8)).toString();
  console.log("PDF header:", header);

  if (header.startsWith("%PDF")) {
    console.log("✅ Valid PDF file");
  } else {
    console.log("❌ Invalid PDF - header does not start with %PDF");
  }
}

downloadPdf()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
