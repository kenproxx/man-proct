import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

let pool: Pool | undefined;
let db: NodePgDatabase<typeof schema> | undefined;

/** Lazy: build không cần DATABASE_URL; chỉ kết nối khi có request thật. */
export function getDb(): NodePgDatabase<typeof schema> {
  if (!db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Chưa cấu hình DATABASE_URL. Xem README để tạo Neon và nhập biến môi trường.");
    // Serverless: 1 connection mỗi instance, Neon pooler lo phần còn lại.
    pool = new Pool({ connectionString: url, max: 1 });
    db = drizzle(pool, { schema });
  }
  return db;
}
export type Db = NodePgDatabase<typeof schema>;
export { schema };
