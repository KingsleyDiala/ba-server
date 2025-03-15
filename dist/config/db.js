import Pool from "pg-pool";
const pool = new Pool({
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    host: process.env.DB_PORT,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    ssl: true,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
});
export default pool;
//# sourceMappingURL=db.js.map