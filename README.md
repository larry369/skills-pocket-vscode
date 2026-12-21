# Skills Pocket

Manage, link, and sync Agent `SKILL.md` libraries across projects and AI tools in Visual Studio Code. Inspect token estimates, link skills via junctions or symlinks, and manage per-target connections from a clean Activity Bar tree view.

## Features

- **Dual-Scope Tree View**: Separate **Project Skills** (current workspace) and **Global Library** (source of truth), with estimated token counts (`~tok`), link counts, and disabled states.
- **Per-Target Link Management**: Expand any global skill to inspect linked projects and agents, and unlink individual targets safely with path-traversal and `realpath` guards.
- **Multi-Agent Linking**: Link skills using junctions on Windows or symlinks on macOS/Linux across OpenCode, Claude Code, OpenAI Codex, Cursor, GitHub Copilot, Gemini CLI, Antigravity, and custom targets.
- **Adopt, Import & Export**: Promote local project skills into the Global Library (converting them into links), import folders containing `SKILL.md`, or export skill folders to disk.
- **Safe Deletion & Quick Search**: Confirm before permanently deleting skills from the Global Library, or use Quick Pick to search and link skills fast.

## Installation

### Install from Open VSX (Cursor, Windsurf, VSCodium, etc.)

1. Open the **Extensions** view in your editor (`Ctrl+Shift+X` / `Cmd+Shift+X`).
2. Search for **Skills Pocket** (`larry369.skills-pocket`) and click **Install**.
   * Alternatively, you can install it directly from the [Open VSX Registry](https://open-vsx.org).

### Install Manually via VSIX (VS Code)

> **Privacy & Security:** **Skills Pocket** is 100% open-source under the MIT License and operates strictly on your local filesystem. It does not collect any telemetry or external data.

1. Download the packaged `skills-pocket-*.vsix` file from the [GitHub Releases](https://github.com/larry369/skills-pocket-vscode/releases) page.
2. In VS Code, open **Extensions → `...` (More Actions) → Install from VSIX...** and select the downloaded file.
3. Open a project folder and click the **Skills Pocket** icon in the Activity Bar.

## Quick Start

1. In **Global Library**, use the **Create Skill** (`+`) button to create a `kebab-case` skill folder. A `SKILL.md` template is created and opened automatically.
2. Edit the frontmatter (`name`, `description`) and content, then save the file.
3. Click **Link to Project...** on the global skill.
4. Choose the target project: the current workspace, a folder picked from disk, or a manually entered absolute path.
5. Select one or more agent targets, then press `Enter`. Existing directories are pre-selected; missing directories are created automatically.
6. Expand **Project Skills** to confirm the linked skill, or expand the global skill to review each linked target.

## Usage

### Tree view

- **Project Skills**: Skills detected under the enabled agent directories of the first workspace folder.
  - `local` – a real folder that exists only in the project.
  - `linked` – a junction/symlink pointing into the Global Library.
  - `disabled` – the folder name ends with `.disabled`; it is detected but treated as inactive.
  - `~N tok` – rough token estimate (`SKILL.md` characters ÷ 4).
- **Global Library**: Skills stored in `skillsPocket.globalDir`. A global skill with links can be expanded to show `project · agent` targets.
- Click any skill to open its `SKILL.md`. Use the **Refresh** button in the view title after changing files or settings externally.

### Commands

| Action | Where | Description |
| --- | --- | --- |
| Create Skill | Global Library group inline `+` | Prompt for a `kebab-case` folder name, create `SKILL.md` from a template, and open it. |
| Search Skills | Global Library group inline `🔍` | Fuzzy-search global skills by name, token estimate, description, or path; then link or open the skill. |
| Import Skill from Folder | Global Library group inline | Pick a folder containing `SKILL.md` and copy it into the Global Library. |
| Link to Project... | Global skill inline | Pick a project and one or more agent targets, then create links. |
| Open SKILL.md | Click a skill / Quick Pick action | Open the skill document in the editor. |
| Toggle Enable/Disable | Project skill inline | Rename the folder between `<name>` and `<name>.disabled`, and update the link registry. |
| Adopt to Global Library | Local project skill inline | Copy a local skill into the Global Library, replace the original folder with a link, and record the link. |
| Export Skill to Folder | Global skill context menu | Copy the skill folder into a chosen destination directory. |
| Unlink from Project | Project skill inline, or a linked target inline/context menu | Remove a link (or a standalone local folder) and clean up the registry entry. |
| Delete Skill from Library | Global skill context menu | After confirmation, permanently delete the skill from the Global Library and remove its registry entries. Project folders are left untouched, so existing links break. |
| Edit Agent Targets (JSON) | View title `⚙` | Open `settings.json` at `skillsPocket.agentTargets`. |
| Refresh Skills | View title `↻` | Rescan both skill scopes and rebuild the tree. |

### Linking behavior

- On Windows, links are directory **junctions**; on macOS/Linux, directory **symlinks** are used. No elevated permissions are required on Windows.
- The destination is `<project>/<agent.projectDir>/<skill-folder>`. Missing agent directories are created automatically.
- If a destination already exists, no link is overwritten; the existing record is synced into the registry instead.
- Enabled agent targets are shown when linking. Use **Edit Agent Targets (JSON)** to add custom tools or set `"enabled": false` to hide a target.

### Unlinking and deletion

- **Unlink from Project** on a project skill removes the folder itself. A linked folder is removed with `unlink`; a standalone local folder is removed recursively.
- Expand a global skill and unlink an individual **linked target** to remove only that connection. Guards skip filesystem roots, the Global Library root, and non-link directories that do not resolve inside the Global Library.
- **Delete Skill from Library** deletes only the global source; it does not remove project folders. Any links to it become broken.

## Configuration

| Setting | Default | Description |
| --- | --- | --- |
| `skillsPocket.globalDir` | `~/agent-skills` (empty setting) | Source-of-truth directory for global skills. `~` is expanded to the user home directory. |
| `skillsPocket.projectRelativeDir` | `.opencode/skills` | Legacy compatibility value for the default relative skill path inside a project. |
| `skillsPocket.agentTargets` | Built-in list (see below) | Agent tool definitions: `id`, `label`, `projectDir`, optional `globalDir`, optional `compatDirs`, and `enabled`. Edit via **Edit Agent Targets (JSON)**. |

Default enabled targets:

| Agent | `projectDir` | `globalDir` | `compatDirs` |
| --- | --- | --- | --- |
| OpenCode | `.opencode/skills` | `~/.config/opencode/skills` | `.claude/skills`, `.agents/skills` |
| Claude Code | `.claude/skills` | `~/.claude/skills` | — |
| OpenAI Codex | `.agents/skills` | `~/.agents/skills` | `.codex/skills` |
| Cursor | `.cursor/skills` | `~/.cursor/skills` | `.agents/skills`, `.claude/skills`, `.codex/skills` |
| GitHub Copilot | `.github/skills` | `~/.copilot/skills` | `.claude/skills`, `.agents/skills` |
| Gemini CLI | `.gemini/skills` | `~/.gemini/skills` | — |
| Antigravity | `.agent/skills` | `~/.gemini/antigravity/skills` | `.agents/skills` |

Disabled by default but available to enable in settings: Windsurf, Amp, and Goose.

Example custom target:

```json
"skillsPocket.agentTargets": [
  {
    "id": "my-agent",
    "label": "My Agent",
    "projectDir": ".my-agent/skills",
    "globalDir": "~/.config/my-agent/skills",
    "compatDirs": [".agents/skills"],
    "enabled": true
  }
]
```

## Notes

- Windows directory junctions are used for linking so local workflows do not require elevated symlink permissions.
- `AGENTS.md` is intentionally kept outside skill syncing to keep project-specific instructions separate from reusable skills.
- Link metadata is stored in `<globalDir>/.skills-pocket.json`; missing link paths are pruned when the registry is read.
- Token estimates are approximate (`SKILL.md` character count ÷ 4), not exact tokenizer output.

## License

This extension is licensed under the [MIT License](LICENSE).
