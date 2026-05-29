#!/usr/bin/env node
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, copyFileSync, statSync } from "node:fs";
import { resolve, join } from "node:path";

const NOTIFY_TEXT = process.env.MF_NOTIFY_TEXT || "myflicker turn complete";

function log(...a) { console.log("[mf-ghostty-notify]", ...a); }
function die(msg, code = 1) { console.error("[mf-ghostty-notify] ERROR:", msg); process.exit(code); }

function findCliPath() {
  if (process.env.MF_CLI_PATH) {
    const p = resolve(process.env.MF_CLI_PATH);
    if (!existsSync(p)) die(`MF_CLI_PATH does not exist: ${p}`);
    return p;
  }
  let prefix;
  try {
    prefix = execSync("npm prefix -g", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    die("could not run `npm prefix -g`; pass MF_CLI_PATH=/abs/path/to/dist/cli.mjs");
  }
  const candidate = join(prefix, "lib", "node_modules", "@myflicker", "cli", "dist", "cli.mjs");
  if (!existsSync(candidate)) {
    die(`could not find dist/cli.mjs at ${candidate}; pass MF_CLI_PATH=...`);
  }
  return candidate;
}

function buildSnippet(varName) {
  return (
    `(()=>{try{const e=process.env||{},isGhostty=e.TERM_PROGRAM==="ghostty"||e.TERM==="xterm-ghostty"||!!e.GHOSTTY_RESOURCES_DIR;` +
    `if(process.stdout&&process.stdout.isTTY&&isGhostty&&!e.CI&&${varName}&&${varName}.success&&(!${varName}.error||${varName}.error.type!=="canceled"))` +
    `{process.stdout.write(${JSON.stringify("\u001b]9;" + NOTIFY_TEXT + "\u0007")})}}catch(_){}})()`
  );
}

function patchSource(src) {
  if (src.includes("mf-ghostty-notify-injected")) {
    return { changed: false, src };
  }

  const re = /return A\.emitEvent\("session\.done",\{sessionId:G,result:\{type:"result",subtype:(\w+)\.success\?"success":"error",isError:!\1\.success,content:\1\.success\?\1\.data\?\.text\|\|"":\1\.error\?\.message\|\|"Unknown error",sessionId:G\}\}\),\1\}\)/;
  const m = src.match(re);
  if (!m) return { changed: false, src };

  const varName = m[1];
  const snippet = buildSnippet(varName);
  const tag = "/*mf-ghostty-notify-injected*/";
  const replacement = `return ${tag}${snippet},` + m[0].slice("return ".length);
  return { changed: true, src: src.replace(re, replacement) };
}

function main() {
  const cliPath = findCliPath();
  log("target:", cliPath);

  const original = readFileSync(cliPath, "utf8");
  const { changed, src } = patchSource(original);

  if (!changed) {
    if (original.includes("mf-ghostty-notify-injected")) {
      log("already patched. nothing to do.");
      return;
    }
    die("anchor not found. myflicker may have changed; please open an issue with your @myflicker/cli version.");
  }

  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const backup = `${cliPath}.bak.${ts}`;
  copyFileSync(cliPath, backup);
  log("backup ->", backup);

  writeFileSync(cliPath, src);

  try {
    execSync(`node --check ${JSON.stringify(cliPath)}`, { stdio: "inherit" });
  } catch (e) {
    log("syntax check FAILED, restoring backup");
    copyFileSync(backup, cliPath);
    die("aborted: bundle syntax invalid after patch");
  }

  log("patched OK. size:", statSync(cliPath).size, "bytes");
  log("note: myflicker upgrades will overwrite dist/cli.mjs; re-run this script after upgrades.");
}

main();
