// Import modules
import pool from "../../config/db.js";
async function checkRecordExists({ argument, tableName, columnName, }) {
    const record = await pool.query(`SELECT * FROM ${tableName} WHERE ${columnName} = '${argument}'`);
    return record.rowCount > 0 ? true : false;
}
async function getRecord({ argument, table_name, column_name, }) {
    const record = await pool.query(`SELECT * FROM ${table_name} WHERE ${column_name} = $1`, [argument]);
    return record.rows;
}
export { checkRecordExists, getRecord };
//# sourceMappingURL=index.js.map