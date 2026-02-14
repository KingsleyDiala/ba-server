import { describe, it, expect } from "@jest/globals";

import { getS3FileUrl } from "../../../src/utils/get-s3-file-url.js";

describe("get-s3-file-url", () => {
  describe("getS3FileUrl", () => {
    it("should generate correct S3 URL with all parameters", () => {
      const result = getS3FileUrl({
        bucket: "my-bucket",
        region: "us-east-1",
        fileName: "test-file.pdf",
      });

      expect(result).toBe("https://my-bucket.s3.us-east-1.amazonaws.com/test-file.pdf");
    });

    it("should handle different regions", () => {
      const euResult = getS3FileUrl({
        bucket: "eu-bucket",
        region: "eu-west-1",
        fileName: "document.pdf",
      });

      expect(euResult).toBe("https://eu-bucket.s3.eu-west-1.amazonaws.com/document.pdf");

      const apResult = getS3FileUrl({
        bucket: "ap-bucket",
        region: "ap-southeast-1",
        fileName: "image.png",
      });

      expect(apResult).toBe("https://ap-bucket.s3.ap-southeast-1.amazonaws.com/image.png");
    });

    it("should handle file names with paths", () => {
      const result = getS3FileUrl({
        bucket: "docs-bucket",
        region: "us-west-2",
        fileName: "uploads/2024/01/document.pdf",
      });

      expect(result).toBe(
        "https://docs-bucket.s3.us-west-2.amazonaws.com/uploads/2024/01/document.pdf"
      );
    });

    it("should handle file names with special characters", () => {
      const result = getS3FileUrl({
        bucket: "my-bucket",
        region: "eu-central-1",
        fileName: "test file (1).pdf",
      });

      expect(result).toBe("https://my-bucket.s3.eu-central-1.amazonaws.com/test file (1).pdf");
    });

    it("should handle different file extensions", () => {
      const pdfUrl = getS3FileUrl({
        bucket: "bucket",
        region: "us-east-1",
        fileName: "file.pdf",
      });
      expect(pdfUrl).toContain(".pdf");

      const jpgUrl = getS3FileUrl({
        bucket: "bucket",
        region: "us-east-1",
        fileName: "image.jpg",
      });
      expect(jpgUrl).toContain(".jpg");

      const docxUrl = getS3FileUrl({
        bucket: "bucket",
        region: "us-east-1",
        fileName: "document.docx",
      });
      expect(docxUrl).toContain(".docx");
    });

    it("should handle bucket names with hyphens", () => {
      const result = getS3FileUrl({
        bucket: "my-company-production-bucket",
        region: "us-east-1",
        fileName: "file.txt",
      });

      expect(result).toBe(
        "https://my-company-production-bucket.s3.us-east-1.amazonaws.com/file.txt"
      );
    });

    it("should handle bucket names with numbers", () => {
      const result = getS3FileUrl({
        bucket: "bucket123",
        region: "us-east-1",
        fileName: "file.txt",
      });

      expect(result).toBe("https://bucket123.s3.us-east-1.amazonaws.com/file.txt");
    });

    it("should handle empty fileName", () => {
      const result = getS3FileUrl({
        bucket: "my-bucket",
        region: "us-east-1",
        fileName: "",
      });

      expect(result).toBe("https://my-bucket.s3.us-east-1.amazonaws.com/");
    });
  });
});
