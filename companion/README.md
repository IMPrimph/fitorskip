# fitorskip (companion)

Local companion for the [FitOrSkip](https://github.com/IMPrimph/fitorskip) browser extension. It grades LinkedIn jobs against your profile using the **Claude Code** (`claude`) or **Codex** (`codex`) CLI you already have, on your own login.

```
npx fitorskip                 # start on 127.0.0.1:47321 and print the pairing code
fitorskip code                # print the pairing code again
fitorskip install-service     # macOS: start at login (after npm i -g fitorskip)
fitorskip remove-service      # macOS: remove the login service
```

- Binds `127.0.0.1` only; every request needs the pairing code; requests from web pages are refused.
- Claude Code runs with no tools, no MCP servers and no settings; Codex runs ephemeral and read-only.
- Data: `~/.fitorskip/` (pairing code, Claude session ids, `server.log`). Optional `~/.fitorskip/profile.md` is used when the extension sends no profile.
- Env: `FITORSKIP_PORT` (default 47321; the extension expects 47321), `FITORSKIP_HOME`.

No dependencies. Node 18+. MIT.
