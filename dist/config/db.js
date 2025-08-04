import Pool from "pg-pool";
import { env } from "../config/env.js";
const pool = new Pool({
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    host: env.DB_PORT,
    port: env.DB_PORT,
    database: env.DB_NAME,
    ssl: true,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
});
export default pool;
//# sourceMappingURL=db.js.map