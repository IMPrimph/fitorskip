# fitorskip (companion)

Local companion for the [FitOrSkip](https://github.com/IMPrimph/fitorskip) browser extension. It grades LinkedIn jobs against your profile using the **Claude Code** (`claude`) or **Codex** (`codex`) CLI you already have, on your own login.

Start the helper in Terminal, keep it open, and paste the code it prints into FitOrSkip Settings.

```sh
npx fitorskip
```

For automatic startup on macOS, stop any helper running in Terminal with Ctrl+C and run these commands in order.

```sh
npm install -g fitorskip
fitorskip install-service
```

Run `npx fitorskip code` to display the pairing code again. Run `fitorskip remove-service` to remove the macOS login service.

- Binds `127.0.0.1` only; every request needs the pairing code; requests from web pages are refused.
- Claude Code runs with no tools, no MCP servers and no settings; Codex runs ephemeral and read-only.
- Local data goes in `~/.fitorskip/`, including the pairing code, temporary work files and `server.log`.
- Env: `FITORSKIP_PORT` (default 47321; the extension expects 47321), `FITORSKIP_HOME`.

No dependencies. Node 18+. MIT.
