# Skills Pocket

Manage, link, and sync Agent `SKILL.md` libraries across projects and AI tools in Visual Studio Code. Inspect token estimates, link skills via junctions or symlinks, and manage per-target connections from a clean Activity Bar tree view.

![Skills Pocket Demo](https://raw.githubusercontent.com/larry369/assets/main/extensions/skills-pocket/readme/demo.gif)

## Features

- **Dual-Scope Tree View**: Separate **Project Skills** (current workspace) and **Global Library** (source of truth), with estimated token counts (`~tok`), link counts, and disabled states.
- **Per-Target Link Management**: Expand any global skill to inspect linked projects and agents, and unlink individual targets safely with path-traversal and `realpath` guards.
- **Multi-Agent Linking**: Link skills using junctions on Windows or symlinks on macOS/Linux across OpenCode, Claude Code, OpenAI Codex, Cursor, GitHub Copilot, Gemini CLI, Antigravity, and custom targets.
- **Adopt, Import & Export**: Promote local project skills into the Global Library (converting them into links), import folders containing `SKILL.md`, or export skill folders to disk.
- **Safe Deletion & Quick Search**: Confirm before permanently deleting skills from the Global Library, or use Quick Pick to search and link skills fast.

## Usage

1. Open the **Skills Pocket** view in the Activity Bar.
2. Create a new skill in **Global Library**, import an existing folder, or click **Search Skills**.
3. Click **Link to Project...** on a skill, choose the target project, and select one or more agent directories.
4. Expand a global skill to review linked targets, or use inline/context actions to toggle enable/disable, adopt, unlink, or export.

## Configuration

- `skillsPocket.globalDir`: Global skills library directory (defaults to `~/agent-skills`).
- `skillsPocket.agentTargets`: Customizable list of agent tool directories, compatibility paths, and `enabled` flags (also accessible via **Edit Agent Targets (JSON)**).

## Notes

- Windows directory junctions are used for linking so local workflows do not require elevated symlink permissions.
- `AGENTS.md` is intentionally kept outside skill syncing to keep project-specific instructions separate from reusable skills.

## License

This extension is licensed under the [MIT License](LICENSE).