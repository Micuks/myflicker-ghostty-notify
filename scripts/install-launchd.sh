#!/usr/bin/env bash
# Installs a launchd LaunchAgent that re-runs patch.mjs whenever
# @myflicker/cli's dist/cli.mjs changes (i.e. after a `npm i -g` upgrade).
set -euo pipefail

LABEL="dev.micuks.myflicker-ghostty-notify"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PATCH_SCRIPT="${REPO_DIR}/patch.mjs"

if [[ ! -f "${PATCH_SCRIPT}" ]]; then
  echo "ERROR: cannot find ${PATCH_SCRIPT}" >&2
  exit 1
fi

# Resolve cli.mjs path. Honor MF_CLI_PATH if set, otherwise derive from npm prefix.
if [[ -n "${MF_CLI_PATH:-}" ]]; then
  CLI_PATH="${MF_CLI_PATH}"
else
  PREFIX="$(npm prefix -g)"
  CLI_PATH="${PREFIX}/lib/node_modules/@myflicker/cli/dist/cli.mjs"
fi

if [[ ! -f "${CLI_PATH}" ]]; then
  echo "ERROR: cli.mjs not found at ${CLI_PATH}" >&2
  echo "Set MF_CLI_PATH to override." >&2
  exit 1
fi

# Resolve node binary the same way the user would invoke it.
NODE_BIN="$(command -v node)"
if [[ -z "${NODE_BIN}" ]]; then
  echo "ERROR: 'node' not on PATH" >&2
  exit 1
fi

PLIST_DIR="${HOME}/Library/LaunchAgents"
PLIST_PATH="${PLIST_DIR}/${LABEL}.plist"
LOG_DIR="${HOME}/Library/Logs/myflicker-ghostty-notify"
LOG_OUT="${LOG_DIR}/stdout.log"
LOG_ERR="${LOG_DIR}/stderr.log"

mkdir -p "${PLIST_DIR}" "${LOG_DIR}"

# WatchPaths fires when the file at the path is replaced/modified.
# ThrottleInterval keeps us from re-running too aggressively during npm install.
cat > "${PLIST_PATH}" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>

  <key>ProgramArguments</key>
  <array>
    <string>${NODE_BIN}</string>
    <string>${PATCH_SCRIPT}</string>
  </array>

  <key>EnvironmentVariables</key>
  <dict>
    <key>MF_CLI_PATH</key>
    <string>${CLI_PATH}</string>
    <key>PATH</key>
    <string>$(dirname "${NODE_BIN}"):/usr/bin:/bin:/usr/sbin:/sbin</string>
  </dict>

  <key>WatchPaths</key>
  <array>
    <string>${CLI_PATH}</string>
  </array>

  <key>RunAtLoad</key>
  <true/>

  <key>ThrottleInterval</key>
  <integer>10</integer>

  <key>StandardOutPath</key>
  <string>${LOG_OUT}</string>

  <key>StandardErrorPath</key>
  <string>${LOG_ERR}</string>
</dict>
</plist>
PLIST

# Reload if it was already loaded.
launchctl unload "${PLIST_PATH}" 2>/dev/null || true
launchctl load -w "${PLIST_PATH}"

echo "installed: ${PLIST_PATH}"
echo "watching:  ${CLI_PATH}"
echo "logs:      ${LOG_OUT}"
echo
echo "It just ran once due to RunAtLoad. Future changes to that file will re-trigger patch.mjs."
echo "To uninstall: scripts/uninstall-launchd.sh"
