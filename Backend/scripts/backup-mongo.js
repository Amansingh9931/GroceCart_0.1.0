import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const uri = process.env.MONGODB_URL;
if (!uri) throw new Error("MONGODB_URL is required");

const output = process.env.BACKUP_DIR || path.resolve("backups");
await mkdir(output, { recursive: true });
const archive = path.join(output, `grocecart-${new Date().toISOString().replace(/[:.]/g, "-")}.gz`);

const child = spawn("mongodump", ["--uri", uri, "--archive", archive, "--gzip"], { stdio: "inherit" });
child.on("exit", (code) => {
  if (code !== 0) process.exitCode = code || 1;
});
