// Import modules
import pool from "../../config/db.js";
import { customAlphabet } from "nanoid";
import { PrismaClient } from "@prisma/client";
import { Student } from "@prisma/client";

const prisma = new PrismaClient();


interface CheckRecordExistsProps {
  argument: string,
  tableName: string,
  columnName: string,
}
interface GetRecordProps {
  argument: number | string;
  table_name: string;
  column_name: string;
}
interface deleteRecordProps {
  argument: string,
  table_name: string,
  column_name: string
}


async function checkRecordExists({argument, tableName, columnName}: CheckRecordExistsProps): Promise<boolean> {
  const record = await pool.query(`SELECT * FROM ${tableName} WHERE ${columnName} = '${argument}'`);
  return record.rowCount > 0 ? true : false;
};

async function generateUniqueID({digits, table_name, column_name}): Promise<string> {
  let ID: any = customAlphabet("1234567890", digits);
  const idExists = await checkRecordExists({
    argument: `${ID()}`,
    tableName: table_name,
    columnName: column_name,
  });

  do {
    const id = customAlphabet('1234567890', digits);
    ID = id();
  } while (idExists === true);

  return ID;
};

async function getRecord({argument, table_name, column_name}: GetRecordProps): Promise<object | []> {
  const record = await pool.query(
    `SELECT * FROM ${table_name} WHERE ${column_name} = $1`, [argument]
  );
  return record.rows;
};

async function getAllRecords(table_name: string): Promise<object | []> {
  const record = await pool.query(
    `SELECT * FROM ${table_name}`,
  );
  return record.rows;
};

async function getJoinedRecords(table1: string, table2: string, key: string): Promise<object | []> {
  const record = await pool.query(
    `SELECT * FROM ${table1} JOIN ${table2} USING (${key})`,
  );
  return record.rows;
};

async function deleteRecord({ argument, table_name, column_name }: deleteRecordProps) : Promise<object> {

  const record = await checkRecordExists({
    argument: argument,
    columnName: column_name,
    tableName: table_name,
  });

  if (!record) {
    return { message: `Record not fount with the id of ${argument}` };
  } else {
    const deleteRecord = await pool.query(
      `DELETE FROM ${table_name} WHERE ${column_name} = $1`, [argument]
    );

    if (deleteRecord) {
      return { message: "Record deleted successfully." };
    } else {
      throw new Error("Something went wrong deleting record.");
    };
  }
}


export {
  checkRecordExists,
  generateUniqueID,
  getRecord,
  deleteRecord,
  getAllRecords,
  getJoinedRecords,
}