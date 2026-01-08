/**
 * AWS S3 Mock
 *
 * Reusable mock for @aws-sdk/client-s3 and @aws-sdk/s3-request-presigner
 * Use setupS3Mocks() before importing services that use S3
 */

import { jest } from "@jest/globals";

// Mock S3 client send method
export const mockS3Send = jest.fn();

// Mock getSignedUrl function
export const mockGetSignedUrl = jest.fn();

// Mock S3 response body
export const createMockS3Body = (content: Buffer | string) => ({
  transformToByteArray: jest.fn().mockResolvedValue(
    Buffer.isBuffer(content) ? content : Buffer.from(content)
  ),
  transformToString: jest.fn().mockResolvedValue(
    Buffer.isBuffer(content) ? content.toString() : content
  ),
});

// Default mock responses
export const mockS3Responses = {
  getObject: (content: Buffer | string = "mock-file-content") => ({
    Body: createMockS3Body(content),
    ContentType: "application/octet-stream",
    ContentLength: Buffer.isBuffer(content) ? content.length : Buffer.from(content).length,
  }),
  putObject: () => ({
    ETag: '"mock-etag-12345"',
    VersionId: "mock-version-id",
  }),
  deleteObject: () => ({
    DeleteMarker: true,
    VersionId: "mock-version-id",
  }),
  headObject: (exists = true) =>
    exists
      ? {
          ContentLength: 1024,
          ContentType: "application/octet-stream",
          ETag: '"mock-etag-12345"',
        }
      : Promise.reject(new Error("NotFound")),
};

/**
 * Setup S3 mocks - call this before importing services that use S3
 *
 * @example
 * ```typescript
 * import { setupS3Mocks, mockS3Send, mockGetSignedUrl } from "../../mocks/aws-s3.mock.js";
 *
 * setupS3Mocks();
 *
 * // Now import the service
 * const { getFileSignedUrl } = await import("../../../src/services/files/signedUrlService.js");
 *
 * // Configure mock responses
 * mockS3Send.mockResolvedValue(mockS3Responses.getObject());
 * mockGetSignedUrl.mockResolvedValue("https://s3.example.com/signed-url");
 * ```
 */
export function setupS3Mocks() {
  // Mock @aws-sdk/client-s3
  jest.unstable_mockModule("@aws-sdk/client-s3", () => ({
    __esModule: true,
    S3Client: jest.fn().mockImplementation(() => ({
      send: mockS3Send,
    })),
    GetObjectCommand: jest.fn().mockImplementation((params) => ({
      ...params,
      _commandName: "GetObjectCommand",
    })),
    PutObjectCommand: jest.fn().mockImplementation((params) => ({
      ...params,
      _commandName: "PutObjectCommand",
    })),
    DeleteObjectCommand: jest.fn().mockImplementation((params) => ({
      ...params,
      _commandName: "DeleteObjectCommand",
    })),
    HeadObjectCommand: jest.fn().mockImplementation((params) => ({
      ...params,
      _commandName: "HeadObjectCommand",
    })),
    ListObjectsV2Command: jest.fn().mockImplementation((params) => ({
      ...params,
      _commandName: "ListObjectsV2Command",
    })),
  }));

  // Mock @aws-sdk/s3-request-presigner
  jest.unstable_mockModule("@aws-sdk/s3-request-presigner", () => ({
    __esModule: true,
    getSignedUrl: mockGetSignedUrl,
  }));
}

/**
 * Reset all S3 mocks - call in beforeEach
 */
export function resetS3Mocks() {
  mockS3Send.mockReset();
  mockGetSignedUrl.mockReset();
}

/**
 * Configure mock for successful file operations
 */
export function configureMockForSuccess(fileContent: Buffer | string = "mock-content") {
  mockS3Send.mockImplementation((command: any) => {
    if (command._commandName === "GetObjectCommand") {
      return Promise.resolve(mockS3Responses.getObject(fileContent));
    }
    if (command._commandName === "PutObjectCommand") {
      return Promise.resolve(mockS3Responses.putObject());
    }
    if (command._commandName === "DeleteObjectCommand") {
      return Promise.resolve(mockS3Responses.deleteObject());
    }
    if (command._commandName === "HeadObjectCommand") {
      return Promise.resolve(mockS3Responses.headObject(true));
    }
    return Promise.resolve({});
  });
  mockGetSignedUrl.mockResolvedValue("https://s3.amazonaws.com/mock-bucket/mock-key?signed=true");
}

/**
 * Configure mock to throw error
 */
export function configureMockForError(errorMessage = "S3 operation failed") {
  mockS3Send.mockRejectedValue(new Error(errorMessage));
  mockGetSignedUrl.mockRejectedValue(new Error(errorMessage));
}
