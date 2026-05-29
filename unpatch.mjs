#!/usr/bin/env node
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, copyFileSync, readdirSync } from "node:fs";
import { resolve, join, dirname } from "node:path";

function log(...a) { console.log("[mf-ghostty-notify:unpatch]", ...a); }
function die(msg) { console.error("[mf-ghostty-notify:unpatch] ERROR:", msg); process.exit(1); }

function findCliPath() {
  if (process.env.MF_CLI_PATH) return resolve(process.env.MF_CLI_PATH);
  const prefix = execSync("npm prefix -g", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  return join(prefix, "lib", "node_modules", "@myflicker", "cli", "dist", "cli.mjs");
}

const cliPath = findCliPath();
if (!existsSync(cliPath)) die(`not found: ${cliPath}`);

const dir = dirname(cliPath);
const base = "cli.mjs";
const backups = readdirSync(dir)
  .filter((f) => f.startsWith(`${base}.bak.`))
  .sort();

if (!backups.length) {
  const cur = readFileSync(cliPath, "utf8");
  if (!cur.includes("mf-ghostty-notify-injected")) {
    log("no patch detected, nothing to do");
    process.exit(0);
  }
  die("no backup files found and current file looks patched; cannot safely auto-restore");
}

const latest = backups[backups.length - 1];
log("restoring from:", latest);
copyFileSync(join(dir, latest), cliPath);
log("done");
