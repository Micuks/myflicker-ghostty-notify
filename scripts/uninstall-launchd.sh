#!/usr/bin/env bash
set -euo pipefail
LABEL="dev.micuks.myflicker-ghostty-notify"
PLIST_PATH="${HOME}/Library/LaunchAgents/${LABEL}.plist"

if [[ -f "${PLIST_PATH}" ]]; then
  launchctl unload "${PLIST_PATH}" 2>/dev/null || true
  rm -f "${PLIST_PATH}"
  echo "removed: ${PLIST_PATH}"
else
  echo "nothing to remove (not installed)."
fi

echo "Note: this does NOT revert any patch already applied to dist/cli.mjs."
echo "      Run 'node unpatch.mjs' to do that."
