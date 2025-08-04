import { z } from "zod";
import dotenv from "dotenv";
import path from "path";
if (process.env.NODE_ENV === "test") {
    dotenv.config({ path: path.resolve(process.cwd(), ".env.test") });
}
const envSchema = z.object({
    PORT: z.string().default("8000"),
    DB_USER: z.string(),
    DB_PASSWORD: z.string(),
    DB_PORT: z.string(),
    DB_HOST: z.string(),
    DB_NAME: z.string(),
    JWT_SECRET: z.string(),
    SENDGRID_API_KEY: z.string(),
    CLIENT_URL: z.string().url(),
    DATABASE_URL: z.string(),
    REMOTE_DATABASE_URL: z.string(),
    UPLOADTHING_TOKEN: z.string(),
    CORS_ORIGINS: z.string(),
    AWS_ACCESS_KEY_ID: z.string(),
    AWS_SECRET_ACCESS_KEY: z.string(),
    AWS_REGION: z.string(),
    AWS_S3_BUCKET_NAME: z.string(),
    AWS_S3_PRIVATE_BUCKET_NAME: z.string(),
});
export const env = envSchema.parse(process.env);
//# sourceMappingURL=env.js.map