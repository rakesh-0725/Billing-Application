
import mysql from 'mysql2/promise';
import { config } from './config.js';

// The store runs on Indian Standard Time, so "today" in reports means the IST day.
export const pool = mysql.createPool({
  ...config.db,
  allowPublicKeyRetrieval: true,
  connectionLimit: 10,
  decimalNumbers: true,
  dateStrings: true,
});

pool.pool.on('connection', (conn) => conn.query("SET time_zone = '+05:30'"));

export async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

export async function transaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
