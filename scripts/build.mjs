import { spawnSync } from "node:child_process";

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// Tren Vercel, DATABASE_URL da co san tu Neon: tu chay migration + seed (idempotent)
// truoc khi build de DB moi co bang va tai khoan chu shop. Build local khong co
// DATABASE_URL thi bo qua phan DB.
if (process.env.DATABASE_URL) {
  console.log("Co DATABASE_URL: chay migration + seed...");
  run("npx", ["tsx", "scripts/migrate.ts"]);
  run("npx", ["tsx", "scripts/seed.ts"]);
} else {
  console.log("Khong co DATABASE_URL: bo qua migration/seed, chi build.");
}
run("npx", ["next", "build"]);
