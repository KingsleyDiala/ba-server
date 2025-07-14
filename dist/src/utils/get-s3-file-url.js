export function getS3FileUrl(params) {
    return `https://${params.bucket}.s3.${params.region}.amazonaws.com/${params.fileName}`;
}
//# sourceMappingURL=get-s3-file-url.js.map