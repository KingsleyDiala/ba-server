import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
export async function uploadPdfToS3(params) {
    const s3 = new S3Client({ region: params.region });
    const command = new PutObjectCommand({
        Bucket: params.bucket,
        Key: params.key,
        Body: params.pdfBuffer,
        ContentType: params.contentType || "application/pdf",
    });
    await s3.send(command);
    return `https://${params.bucket}.s3.${params.region}.amazonaws.com/${params.key}`;
}
//# sourceMappingURL=s3-upload-pdf.js.map