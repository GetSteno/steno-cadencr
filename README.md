# Sténo for CadencR

[Version française](README.fr.md)

A [CadencR](https://github.com/merkr-software/CadencR) tab that puts your [Sténo](https://github.com/GetSteno/Steno) meetings next to your conversation with the agent.

## What it does

- **Read your meetings.** Browse the recent ones, search them, and open one to see its participants, decisions, actions, summary and transcript.
- **Start and stop listening.** Give the meeting a title and a Sténo project, then click Start. Click Stop when you are done.
- **Go further with the agent.** Each meeting offers a ready-to-copy request. Paste it in the conversation and the agent reads the meeting through Sténo's MCP server.

## Requirements

- A Sténo release that includes `steno listen` (GetSteno/Steno#1078). Older releases make the tab ask you to update Sténo. See the [installation instructions](https://github.com/GetSteno/Steno#installation).
- `steno` on the PATH of your login shell (for example `~/.local/bin`), because CadencR looks programs up there.
- macOS or Linux, x86-64.
- For Start and Stop, the Sténo app must be open: the tab does not launch it.

## Trust and privacy

CadencR asks you to confirm "I trust this code" when you install a tab that can run commands. This tab declares a single program, `steno`, and runs nothing else. It has no network access, no backend and no other permission.

- It shows only what `steno mcp call` and `steno listen status` print. Confidential meetings are never listed or shown: Sténo itself keeps them out.
- It only reads. The one thing that has an effect is listening, and only when you click Start or Stop. Nothing starts or stops on a timer, on load or when you switch conversation.
- It never reads Sténo's database or files.
- Audio never goes through the tab.

## Install locally

```bash
npm ci
npm run build
mkdir -p ~/.cadencr/plugins/tabs/steno
cp -r tab.json icon.svg dist ~/.cadencr/plugins/tabs/steno/
```

Restart CadencR, then open the Sténo tab in a conversation.

## Development

```bash
npm ci
npm run typecheck   # TypeScript
npm test            # Vitest
npm run build       # builds dist/
npm run validate    # needs the cadencr CLI on your PATH
```

See `docs/manual-check.md` for the manual run in CadencR. CI pins the CadencR CLI and validates the tab. Pushing a tag `v*` builds the package and attaches it to a GitHub release; the registry submission templates are in `registry/`.

## License

MIT, see `LICENSE`.
