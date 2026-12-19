import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as vscode from 'vscode';

export type AgentScope = 'global' | 'project';

export interface AgentTarget {
    id: string;
    label: string;
    projectDir: string;
    globalDir?: string;
    compatDirs?: string[];
    enabled?: boolean;
}

export interface LinkRecord {
    projectDir: string;
    agentId: string;
    agentLabel: string;
}

export interface SkillInfo {
    name: string;
    description: string;
    dirPath: string;
    skillFilePath: string;
    scope: AgentScope;
    estimatedTokens: number;
    isSymlink: boolean;
    disabled?: boolean;
    agentId?: string;
    agentLabel?: string;
}

type LinkRegistry = Record<string, Array<string | LinkRecord>>;

const DEFAULT_AGENT_TARGETS: AgentTarget[] = [
    {
        id: 'opencode',
        label: 'OpenCode',
        projectDir: '.opencode/skills',
        globalDir: '~/.config/opencode/skills',
        compatDirs: ['.claude/skills', '.agents/skills'],
        enabled: true,
    },
    {
        id: 'claude',
        label: 'Claude Code',
        projectDir: '.claude/skills',
        globalDir: '~/.claude/skills',
        compatDirs: [],
        enabled: true,
    },
    {
        id: 'codex',
        label: 'OpenAI Codex',
        projectDir: '.agents/skills',
        globalDir: '~/.agents/skills',
        compatDirs: ['.codex/skills'],
        enabled: true,
    },
    {
        id: 'cursor',
        label: 'Cursor',
        projectDir: '.cursor/skills',
        globalDir: '~/.cursor/skills',
        compatDirs: ['.agents/skills', '.claude/skills', '.codex/skills'],
        enabled: true,
    },
    {
        id: 'copilot',
        label: 'GitHub Copilot',
        projectDir: '.github/skills',
        globalDir: '~/.copilot/skills',
        compatDirs: ['.claude/skills', '.agents/skills'],
        enabled: true,
    },
    {
        id: 'gemini',
        label: 'Gemini CLI',
        projectDir: '.gemini/skills',
        globalDir: '~/.gemini/skills',
        compatDirs: [],
        enabled: true,
    },
    {
        id: 'antigravity',
        label: 'Antigravity',
        projectDir: '.agent/skills',
        globalDir: '~/.gemini/antigravity/skills',
        compatDirs: ['.agents/skills'],
        enabled: true,
    },
    {
        id: 'windsurf',
        label: 'Windsurf',
        projectDir: '.windsurf/skills',
        globalDir: '~/.codeium/windsurf/skills',
        compatDirs: [],
        enabled: false,
    },
    {
        id: 'amp',
        label: 'Amp',
        projectDir: '.agents/skills',
        globalDir: '~/.config/agents/skills',
        compatDirs: [],
        enabled: false,
    },
    {
        id: 'goose',
        label: 'Goose',
        projectDir: '.goose/skills',
        globalDir: '~/.config/goose/skills',
        compatDirs: [],
        enabled: false,
    },
];

export class SkillManager {
    private expandHome(p: string): string {
        if (!p) return p;
        if (p === '~') return os.homedir();
        if (p.startsWith('~/') || p.startsWith('~\\')) {
            return path.join(os.homedir(), p.slice(2));
        }
        return p;
    }

    public getGlobalDir(): string {
        const config = vscode.workspace.getConfiguration('skillsPocket');
        const customDir = config.get<string>('globalDir')?.trim();
        if (customDir) return this.expandHome(customDir);
        return path.join(os.homedir(), 'agent-skills');
    }

    public getAgentTargets(includeDisabled = false): AgentTarget[] {
        const config = vscode.workspace.getConfiguration('skillsPocket');
        const configured = config.get<AgentTarget[]>('agentTargets');
        const base =
            Array.isArray(configured) && configured.length > 0
                ? configured
                : DEFAULT_AGENT_TARGETS;

        return base
            .filter((t) => t && t.id && t.projectDir && (includeDisabled || t.enabled !== false))
            .map((t) => ({
                ...t,
                globalDir: t.globalDir ? this.expandHome(t.globalDir) : undefined,
                compatDirs: Array.isArray(t.compatDirs) ? t.compatDirs : [],
            }));
    }

    public detectProjectAgentDirs(
        baseProjectDir: string
    ): Array<AgentTarget & { fullPath: string; exists: boolean }> {
        const targets = this.getAgentTargets();
        return targets.map((target) => {
            const fullPath = path.join(baseProjectDir, target.projectDir);
            return {
                ...target,
                fullPath,
                exists: fs.existsSync(fullPath),
            };
        });
    }

    public scanAllProjectSkills(): SkillInfo[] {
        const folder = vscode.workspace.workspaceFolders?.[0];
        if (!folder) return [];

        const detected = this.detectProjectAgentDirs(folder.uri.fsPath);
        const seenDirs = new Set<string>();
        const results: SkillInfo[] = [];

        for (const target of detected) {
            if (!target.exists) continue;
            const resolved = path.resolve(target.fullPath).toLowerCase();
            if (seenDirs.has(resolved)) continue;
            seenDirs.add(resolved);

            const skills = this.scanSkills(target.fullPath, 'project', {
                id: target.id,
                label: target.label,
            });
            results.push(...skills);
        }

        return results.sort((a, b) => {
            const byName = a.name.localeCompare(b.name);
            if (byName !== 0) return byName;
            return (a.agentId || '').localeCompare(b.agentId || '');
        });
    }

    public scanSkills(
        targetDir: string,
        scope: AgentScope,
        agentMeta?: { id: string; label: string }
    ): SkillInfo[] {
        if (!fs.existsSync(targetDir)) return [];

        const entries = fs.readdirSync(targetDir, { withFileTypes: true });
        const skills: SkillInfo[] = [];

        for (const entry of entries) {
            const fullPath = path.join(targetDir, entry.name);
            const stat = fs.lstatSync(fullPath);
            const isSymlink = stat.isSymbolicLink();

            if (!entry.isDirectory() && !isSymlink) continue;

            const skillFile = path.join(fullPath, 'SKILL.md');
            if (!fs.existsSync(skillFile)) continue;

            const disabled = entry.name.endsWith('.disabled');
            const fallbackName = disabled ? entry.name.replace(/\.disabled$/, '') : entry.name;

            const content = fs.readFileSync(skillFile, 'utf-8');
            const { name, description } = this.parseFrontmatter(content, fallbackName);
            const estimatedTokens = Math.ceil(content.length / 4);

            skills.push({
                name,
                description,
                dirPath: fullPath,
                skillFilePath: skillFile,
                scope,
                estimatedTokens,
                isSymlink,
                disabled,
                agentId: agentMeta?.id,
                agentLabel: agentMeta?.label,
            });
        }

        return skills.sort((a, b) => a.name.localeCompare(b.name));
    }

    private parseFrontmatter(content: string, fallbackName: string) {
        const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        if (!match) return { name: fallbackName, description: '' };

        const yaml = match[1];
        const nameMatch = yaml.match(/^name:\s*(.+)$/m);
        const descMatch = yaml.match(/^description:\s*(.+)$/m);

        return {
            name: nameMatch ? nameMatch[1].trim().replace(/^["']|["']$/g, '') : fallbackName,
            description: descMatch ? descMatch[1].trim().replace(/^["']|["']$/g, '') : '',
        };
    }

    private getRegistryPath(): string {
        return path.join(this.getGlobalDir(), '.skills-pocket.json');
    }

    private readRegistry(): LinkRegistry {
        const regPath = this.getRegistryPath();
        if (!fs.existsSync(regPath)) return {};
        try {
            const parsed = JSON.parse(fs.readFileSync(regPath, 'utf-8')) as LinkRegistry;
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            return {};
        }
    }

    private writeRegistry(data: LinkRegistry): void {
        const globalDir = this.getGlobalDir();
        if (!fs.existsSync(globalDir)) {
            fs.mkdirSync(globalDir, { recursive: true });
        }
        fs.writeFileSync(this.getRegistryPath(), JSON.stringify(data, null, 2), 'utf-8');
    }

    private normalizeRecords(rawList: Array<string | LinkRecord>): LinkRecord[] {
        const targets = this.getAgentTargets(true);
        return rawList.map((item) => {
            if (typeof item === 'string') {
                const matched = targets.find((t) => item.includes(t.projectDir.replace(/\//g, path.sep)));
                return {
                    projectDir: item,
                    agentId: matched?.id ?? 'custom',
                    agentLabel: matched?.label ?? 'Custom',
                };
            }
            return item;
        });
    }

    public getLinkedProjects(skillName: string): LinkRecord[] {
        const data = this.readRegistry();
        const rawList = data[skillName] || [];
        const normalized = this.normalizeRecords(rawList);
        const validList = normalized.filter((rec) => fs.existsSync(rec.projectDir));

        if (validList.length !== rawList.length) {
            data[skillName] = validList;
            this.writeRegistry(data);
        }

        return validList;
    }

    private recordLink(skillName: string, record: LinkRecord): void {
        const data = this.readRegistry();
        const current = this.normalizeRecords(data[skillName] || []);
        const exists = current.some(
            (r) =>
                r.projectDir.toLowerCase() === record.projectDir.toLowerCase() &&
                r.agentId === record.agentId
        );
        if (!exists) {
            current.push(record);
        }
        data[skillName] = current;
        this.writeRegistry(data);
    }

    private removeLinkRecord(skillName: string, destPath: string): void {
        const data = this.readRegistry();
        if (!data[skillName]) return;
        const current = this.normalizeRecords(data[skillName]);
        data[skillName] = current.filter(
            (r) => r.projectDir.toLowerCase() !== destPath.toLowerCase()
        );
        this.writeRegistry(data);
    }

    public async pickBaseProjectDir(): Promise<string | undefined> {
        const items: Array<vscode.QuickPickItem & { action: 'current' | 'browse' | 'input' }> = [];
        const currentFolder = vscode.workspace.workspaceFolders?.[0];

        if (currentFolder) {
            const detected = this.detectProjectAgentDirs(currentFolder.uri.fsPath)
                .filter((d) => d.exists)
                .map((d) => d.id);

            items.push({
                label: `$(folder-opened) Current Project: ${currentFolder.name}`,
                description: detected.length > 0 ? `Detected: ${detected.join(', ')}` : currentFolder.uri.fsPath,
                detail: currentFolder.uri.fsPath,
                action: 'current',
            });
        }

        items.push(
            { label: '$(folder) Browse and Select Folder (Pick Folder)...', action: 'browse' },
            { label: '$(edit) Enter Project Path Manually...', action: 'input' }
        );

        const choice = await vscode.window.showQuickPick(items, {
            placeHolder: 'Select target project to link the skill to',
        });
        if (!choice) return undefined;

        if (choice.action === 'current' && currentFolder) return currentFolder.uri.fsPath;
        if (choice.action === 'browse') {
            const picked = await vscode.window.showOpenDialog({
                canSelectFiles: false,
                canSelectFolders: true,
                canSelectMany: false,
                openLabel: 'Select Target Project Folder',
            });
            return picked?.[0]?.fsPath;
        }
        if (choice.action === 'input') {
            const input = await vscode.window.showInputBox({
                prompt: 'Enter full path of target project',
                placeHolder: 'e.g. D:\\Projects\\my-app',
            });
            return input?.trim() || undefined;
        }

        return undefined;
    }

    public async pickTargetAgents(
        baseProjectDir: string
    ): Promise<Array<AgentTarget & { fullPath: string; exists: boolean }>> {
        const detected = this.detectProjectAgentDirs(baseProjectDir);
        const anyExists = detected.some((d) => d.exists);

        const picks = await vscode.window.showQuickPick(
            detected.map((t, idx) => ({
                label: `${t.exists ? '$(check-all)' : '$(folder)'} ${t.label}`,
                description: t.projectDir,
                detail: t.exists ? 'Directory detected in project (pre-selected)' : 'Not created yet; will be created automatically',
                picked: anyExists ? t.exists : idx === 0,
                target: t,
            })),
            {
                placeHolder: 'Select target agents to link (multi-select: Space to toggle, Enter to confirm)',
                canPickMany: true,
            }
        );

        return picks ? picks.map((p) => p.target) : [];
    }

    public async linkSkillToProject(skill: SkillInfo): Promise<number> {
        const baseProjectDir = await this.pickBaseProjectDir();
        if (!baseProjectDir) return 0;

        const selectedTargets = await this.pickTargetAgents(baseProjectDir);
        if (selectedTargets.length === 0) return 0;

        const folderName = path.basename(skill.dirPath).replace(/\.disabled$/, '');
        const linkType = process.platform === 'win32' ? 'junction' : 'dir';
        let linkedCount = 0;

        for (const target of selectedTargets) {
            if (!fs.existsSync(target.fullPath)) {
                fs.mkdirSync(target.fullPath, { recursive: true });
            }

            const destPath = path.join(target.fullPath, folderName);
            if (fs.existsSync(destPath)) {
                this.recordLink(skill.name, {
                    projectDir: destPath,
                    agentId: target.id,
                    agentLabel: target.label,
                });
                continue;
            }

            fs.symlinkSync(skill.dirPath, destPath, linkType);
            this.recordLink(skill.name, {
                projectDir: destPath,
                agentId: target.id,
                agentLabel: target.label,
            });
            linkedCount++;
        }

        vscode.window.showInformationMessage(
            linkedCount > 0
                ? `Linked ${folderName} to ${linkedCount} agent directory(ies)`
                : `${folderName} already exists in selected agent directory(ies); registry synced`
        );
        return linkedCount;
    }

    public unlinkSkillFromProject(skill: SkillInfo): void {
        if (skill.scope !== 'project') return;

        if (skill.isSymlink) {
            fs.unlinkSync(skill.dirPath);
        } else {
            fs.rmSync(skill.dirPath, { recursive: true, force: true });
        }

        this.removeLinkRecord(skill.name, skill.dirPath);
        vscode.window.showInformationMessage(
            `Removed: ${skill.name}${skill.agentLabel ? ` (${skill.agentLabel})` : ''}`
        );
    }

    public toggleDisableSkill(skill: SkillInfo): void {
        if (skill.scope !== 'project') return;

        const parentDir = path.dirname(skill.dirPath);
        const currentName = path.basename(skill.dirPath);
        const isDisabled = currentName.endsWith('.disabled');
        const nextName = isDisabled
            ? currentName.replace(/\.disabled$/, '')
            : `${currentName}.disabled`;
        const nextPath = path.join(parentDir, nextName);

        if (fs.existsSync(nextPath)) {
            vscode.window.showWarningMessage(`Cannot toggle: target name already exists (${nextName})`);
            return;
        }

        fs.renameSync(skill.dirPath, nextPath);

        const data = this.readRegistry();
        if (data[skill.name]) {
            const current = this.normalizeRecords(data[skill.name]);
            data[skill.name] = current.map((r) =>
                r.projectDir.toLowerCase() === skill.dirPath.toLowerCase()
                    ? { ...r, projectDir: nextPath }
                    : r
            );
            this.writeRegistry(data);
        }

        vscode.window.showInformationMessage(
            `${skill.name} is now ${isDisabled ? 'enabled' : 'disabled'}`
        );
    }

    public adoptSkillToGlobal(skill: SkillInfo): boolean {
        if (skill.scope !== 'project' || skill.isSymlink) {
            vscode.window.showInformationMessage('This skill is already linked; no adoption needed.');
            return false;
        }

        const globalDir = this.getGlobalDir();
        if (!fs.existsSync(globalDir)) {
            fs.mkdirSync(globalDir, { recursive: true });
        }

        const folderName = path.basename(skill.dirPath).replace(/\.disabled$/, '');
        const destGlobalPath = path.join(globalDir, folderName);

        if (fs.existsSync(destGlobalPath)) {
            vscode.window.showWarningMessage(
                `${folderName} already exists in Global Library. Please rename or merge manually.`
            );
            return false;
        }

        fs.cpSync(skill.dirPath, destGlobalPath, { recursive: true });
        fs.rmSync(skill.dirPath, { recursive: true, force: true });

        const linkType = process.platform === 'win32' ? 'junction' : 'dir';
        fs.symlinkSync(destGlobalPath, skill.dirPath, linkType);

        this.recordLink(skill.name, {
            projectDir: skill.dirPath,
            agentId: skill.agentId ?? 'custom',
            agentLabel: skill.agentLabel ?? 'Custom',
        });

        vscode.window.showInformationMessage(`Adopted ${skill.name} into Global Library and converted to link`);
        return true;
    }

    public async importSkillFromFolder(): Promise<boolean> {
        const picked = await vscode.window.showOpenDialog({
            canSelectFiles: false,
            canSelectFolders: true,
            canSelectMany: false,
            openLabel: 'Select Folder Containing SKILL.md',
        });
        if (!picked || picked.length === 0) return false;

        const srcDir = picked[0].fsPath;
        if (!fs.existsSync(path.join(srcDir, 'SKILL.md'))) {
            vscode.window.showWarningMessage('No SKILL.md found in the selected folder');
            return false;
        }

        const folderName = path.basename(srcDir);
        const destDir = path.join(this.getGlobalDir(), folderName);
        if (fs.existsSync(destDir)) {
            vscode.window.showWarningMessage(`${folderName} already exists in Global Library`);
            return false;
        }

        fs.mkdirSync(this.getGlobalDir(), { recursive: true });
        fs.cpSync(srcDir, destDir, { recursive: true });
        vscode.window.showInformationMessage(`Imported ${folderName} into Global Library`);
        return true;
    }

    public async exportSkillToFolder(skill: SkillInfo): Promise<boolean> {
        const picked = await vscode.window.showOpenDialog({
            canSelectFiles: false,
            canSelectFolders: true,
            canSelectMany: false,
            openLabel: 'Select Destination Folder for Export',
        });
        if (!picked || picked.length === 0) return false;

        const folderName = path.basename(skill.dirPath).replace(/\.disabled$/, '');
        const destDir = path.join(picked[0].fsPath, folderName);
        if (fs.existsSync(destDir)) {
            vscode.window.showWarningMessage(`${folderName} already exists at destination`);
            return false;
        }

        fs.cpSync(skill.dirPath, destDir, { recursive: true });
        vscode.window.showInformationMessage(`Exported ${folderName} to ${destDir}`);
        return true;
    }

    public createSkillTemplate(name: string): string {
        const globalDir = this.getGlobalDir();
        const skillDir = path.join(globalDir, name);
        const skillFile = path.join(skillDir, 'SKILL.md');

        fs.mkdirSync(skillDir, { recursive: true });
        const template = `---
name: ${name}
description: Brief description of what this skill does and when to trigger it
---

# ${name}

## Goals & Guidelines
- Define the workflows and standards the agent should follow here
`;
        fs.writeFileSync(skillFile, template, 'utf-8');
        return skillFile;
    }

    public unlinkRecord(skillName: string, record: LinkRecord): void {
        const targetPath = record.projectDir;
        if (!targetPath) return;

        const globalRoot = path.resolve(this.getGlobalDir());
        const resolvedTarget = path.resolve(targetPath);

        // Guard: never allow deleting Global Library itself or filesystem root
        if (resolvedTarget === globalRoot || path.dirname(resolvedTarget) === resolvedTarget) {
            vscode.window.showWarningMessage(`Skipped dangerous path: ${targetPath}`);
            return;
        }

        if (fs.existsSync(targetPath)) {
            const stat = fs.lstatSync(targetPath);

            if (stat.isSymbolicLink()) {
                // Use unlinkSync for Windows junctions/symlinks and POSIX symlinks
                fs.unlinkSync(targetPath);
            } else if (stat.isDirectory()) {
                // Verify realpath resolves inside Global Library to avoid deleting standalone local projects
                let pointsToGlobalSkill = false;
                try {
                    const realPath = fs.realpathSync(targetPath).toLowerCase();
                    pointsToGlobalSkill = realPath.startsWith(globalRoot.toLowerCase());
                } catch {
                    pointsToGlobalSkill = false;
                }

                if (!pointsToGlobalSkill) {
                    vscode.window.showWarningMessage(
                        `Target is not a link and does not belong to Global Library; skipped removal: ${targetPath}`
                    );
                    return;
                }

                fs.rmSync(targetPath, { recursive: true, force: true });
            } else {
                fs.unlinkSync(targetPath);
            }
        }

        this.removeLinkRecord(skillName, targetPath);
        vscode.window.showInformationMessage(
            `Unlinked: ${skillName} [${record.agentLabel}]`
        );
    }

    public deleteGlobalSkill(skill: SkillInfo): boolean {
        if (skill.scope !== 'global') return false;

        const globalRoot = path.resolve(this.getGlobalDir());
        const resolvedTarget = path.resolve(skill.dirPath);

        // Guard: never allow deleting Global Library root or external paths
        if (
            resolvedTarget === globalRoot ||
            !resolvedTarget.toLowerCase().startsWith((globalRoot + path.sep).toLowerCase())
        ) {
            vscode.window.showWarningMessage(`Skipped path outside Global Library: ${skill.dirPath}`);
            return false;
        }

        if (!fs.existsSync(skill.dirPath)) {
            return false;
        }

        fs.rmSync(skill.dirPath, { recursive: true, force: true });

        // Remove registry entries for this skill without touching project folders
        const data = this.readRegistry();
        const folderKey = path.basename(skill.dirPath).replace(/\.disabled$/, '');
        delete data[skill.name];
        delete data[folderKey];
        this.writeRegistry(data);

        vscode.window.showInformationMessage(`Deleted from Global Library: ${skill.name}`);
        return true;
    }
}