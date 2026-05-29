# myflicker-ghostty-notify

Patch [myflicker](https://www.npmjs.com/) CLI's bundled `dist/cli.mjs` so that when the assistant finishes a turn, the CLI writes an OSC 9 escape sequence to stdout — which [Ghostty](https://ghostty.org/) renders as a native macOS/Linux desktop notification.

Like Claude Code's "command finished" notification, but for myflicker, and triggered by the assistant turn actually ending rather than a shell-level hook.

## Why a patch and not a hook?

myflicker has a `Stop` hook, but hooks run as subprocesses without an attached TTY. OSC 9 requires writing the escape sequence into the live terminal's input stream, so it must come from the CLI's main process. This script injects a tiny guarded write at the one place inside the bundle that fires exactly once per completed turn.

## Requirements

- macOS or Linux
- [Ghostty](https://ghostty.org/) terminal (the patch is a no-op in any other terminal)
- `@myflicker/cli` installed globally via npm
- Node 18+

## Install / Apply

```bash
git clone https://github.com/Micuks/myflicker-ghostty-notify.git
cd myflicker-ghostty-notify
node patch.mjs
```

Output looks like:

```
[mf-ghostty-notify] target: /Users/you/.nvm/versions/node/.../node_modules/@myflicker/cli/dist/cli.mjs
[mf-ghostty-notify] backup -> .../dist/cli.mjs.bak.2026-05-29T...
[mf-ghostty-notify] patched OK. size: 10165876 bytes
```

Start a fresh `myflicker` session in Ghostty and ask it anything. When it finishes replying, you should see a Ghostty desktop notification.

## Customize the message

```bash
MF_NOTIFY_TEXT="done!" node patch.mjs
```

## Custom install location

If you don't use `npm -g` (e.g. nvm with a non-standard prefix, or pnpm), point at the bundle directly:

```bash
MF_CLI_PATH=/abs/path/to/@myflicker/cli/dist/cli.mjs node patch.mjs
```

## Undo

```bash
node unpatch.mjs
```

This restores the most recent `dist/cli.mjs.bak.*` backup created by `patch.mjs`.

## Auto re-apply after `npm i -g @myflicker/cli` upgrades (macOS)

Upgrades overwrite `dist/cli.mjs`, wiping the patch. To make the patch self-heal, install a launchd LaunchAgent that watches the bundle and re-runs `patch.mjs` whenever the file is replaced:

```bash
scripts/install-launchd.sh
```

It writes `~/Library/LaunchAgents/dev.micuks.myflicker-ghostty-notify.plist`, loads it, and runs `patch.mjs` once at install time (idempotent: a no-op if already patched). Logs go to `~/Library/Logs/myflicker-ghostty-notify/{stdout,stderr}.log`.

To remove the watcher (does not undo the patch itself):

```bash
scripts/uninstall-launchd.sh
```

If your `cli.mjs` lives somewhere other than the default `npm prefix -g`, pass `MF_CLI_PATH` to `install-launchd.sh` and it will hardcode that path into the plist.

Linux equivalent: a systemd path unit on `PathChanged=` or an `inotifywait` loop pointed at the same file. Not shipped here yet.

## Guards

The injected code only writes the OSC 9 sequence when **all** of these hold:

- `process.stdout.isTTY` — never pollutes piped/JSON output
- One of: `TERM_PROGRAM=ghostty`, `TERM=xterm-ghostty`, or `GHOSTTY_RESOURCES_DIR` is set
- `!process.env.CI`
- The turn result is `success` and not `canceled`

So this is safe to leave installed even when you're not using Ghostty.

## How it works

The bundle contains exactly one `A.emitEvent("session.done", ...)` call inside the `session.send` handler. That handler is the single funnel for every turn — interactive TUI, headless `--print`, ACP, all go through it. The patch wraps the final `return` with a comma expression that performs the notification first, then continues with the original emit + return value, leaving runtime behavior unchanged.

In simplified form:

```js
// before
return A.emitEvent("session.done", { /* ... */ }), j;

// after
return (()=>{ /* OSC 9 if guards pass */ })(),
       A.emitEvent("session.done", { /* ... */ }), j;
```

## Caveats

- **Upgrades wipe it — unless you install the watcher.** `npm i -g @myflicker/cli@<newer>` overwrites `dist/cli.mjs`. Either re-run `node patch.mjs` after upgrading, or install the launchd watcher described above (verified end-to-end: simulated bundle overwrite → marker reappears within ~10s).
- **Anchor may shift.** The patch matches an exact substring from the bundle. If myflicker reorganizes the `session.send` handler, the script will exit with `anchor not found` instead of corrupting anything.
- **Bundle-only.** No source-level fix here; this exists because there's no upstream config knob for Ghostty notifications.
- **No third-party code redistributed.** This repo only ships the patcher; it never bundles myflicker itself.

## License

MIT
