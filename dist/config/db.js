import Pool from 'pg-pool';
const pool = new Pool({
    user: 'kingsley-diala',
    password: 'starboybuski',
    host: 'localhost',
    port: 5432,
    database: 'tickets'
});
export default pool;
//# sourceMappingURL=db.js.map