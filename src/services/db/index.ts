// Import modules
import pool from "../../config/db.js";

interface CheckRecordExistsProps {
  argument: string;
  tableName: string;
  columnName: string;
}
interface GetRecordProps {
  argument: number | string;
  table_name: string;
  column_name: string;
}

async function checkRecordExists({
  argument,
  tableName,
  columnName,
}: CheckRecordExistsProps): Promise<boolean> {
  const record = await pool.query(
    `SELECT * FROM ${tableName} WHERE ${columnName} = '${argument}'`
  );
  return record.rowCount > 0 ? true : false;
}

async function getRecord({
  argument,
  table_name,
  column_name,
}: GetRecordProps): Promise<object | []> {
  const record = await pool.query(
    `SELECT * FROM ${table_name} WHERE ${column_name} = $1`,
    [argument]
  );
  return record.rows;
}

export { checkRecordExists, getRecord };
