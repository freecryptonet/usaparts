import mysql from "mysql2/promise";
import { env } from "./env";

let pool: mysql.Pool | null = null;
export function db(): mysql.Pool {
  if (!pool) pool = mysql.createPool({ uri: env.databaseUrl(), connectionLimit: 5 });
  return pool;
}
export async function query<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await db().query(sql, params);
  return rows as T[];
}
