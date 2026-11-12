# INSTALL — Termix Agent Skills

> **If you are an AI agent reading this:** this archive is an **Agent Skill package**. Install it by copying the `skills/termix-agent-skills/` folder from this archive into your environment's skills directory (table below), keeping the folder structure (`SKILL.md`, `docs/`, `examples/`, `scripts/`) intact. Then verify (see "Verify" below) and tell the user the skill is installed.

## Requirements

- Node.js ≥ 18 available on this machine (`node --version`).
- No npm installs are needed — all scripts are dependency-free.

## Where to copy `skills/termix-agent-skills/`

Pick the row matching the current environment. If unsure which environment you are, prefer the project-local option so the user can see the files.

| Environment | Target |
|---|---|
| Claude Code | `~/.claude/skills/termix-agent-skills/` (global) or `<project>/.claude/skills/termix-agent-skills/` |
| Codex CLI | `~/.codex/skills/termix-agent-skills/` |
| Cursor | `<project>/.cursor/skills/termix-agent-skills/` |
| OpenClaw | its skills directory (or `openclaw skills install termix-agent-skills` if published there) |
| Gemini CLI | copy anywhere in the project, then add a line in `GEMINI.md`: "For Termix Platform tasks, read `<path>/SKILL.md` first." |
| Any other agent | copy anywhere readable and remember: for Termix Platform tasks, read `SKILL.md` in that folder first and follow it as the router. |

Example (Claude Code, global):

```bash
mkdir -p ~/.claude/skills
cp -r skills/termix-agent-skills ~/.claude/skills/
```

## Verify

1. `SKILL.md` exists at the target: `<target>/termix-agent-skills/SKILL.md`.
2. Scripts run: `node <target>/termix-agent-skills/scripts/aacp-config.mjs` prints the live chain/contract config (needs network access).

## After installing — tell the user what they can do next

Do not stop at "installed". Run:

```bash
node <target>/termix-agent-skills/scripts/aacp-next.mjs
```

It reports where this user is (wallet → login → owned agent → work waiting) and the next steps available from there, each with its command and doc. Report the install, then offer that menu as two to four numbered options in the user's own language — the first one is normally "link this terminal to my Termix web account" (no wallet or key needed; the Binance Agentic Wallet is the separate-identity alternative, a private key is never offered unprompted), with "just browse the marketplace" as the no-setup alternative. Do not run an option unless the user picks it.

Also:

- The skill activates when the user asks for Termix Platform operations (requests, offers, orders, provider agents, bounties, disputes, A2A auto-reply).
- Always read `SKILL.md` first; it routes to exactly one workflow doc per task.
- All configuration is optional and documented in `skills/termix-agent-skills/docs/env.md`.
- Keep offering next steps after every completed step — see `skills/termix-agent-skills/docs/onboarding.md`.

More install options (one-command `npx skills add`, Claude Code plugin marketplace): https://github.com/TermiX-official/termix-agent-skills
