"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.SkillManager = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const vscode = __importStar(require("vscode"));
const DEFAULT_AGENT_TARGETS = [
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
class SkillManager {
    expandHome(p) {
        if (!p)
            return p;
        if (p === '~')
            return os.homedir();
        if (p.startsWith('~/') || p.startsWith('~\\')) {
            return path.join(os.homedir(), p.slice(2));
        }
        return p;
    }
    getGlobalDir() {
        const config = vscode.workspace.getConfiguration('skillsPocket');
        const customDir = config.get('globalDir')?.trim();
        if (customDir)
            return this.expandHome(customDir);
        return path.join(os.homedir(), 'agent-skills');
    }
    getAgentTargets(includeDisabled = false) {
        const config = vscode.workspace.getConfiguration('skillsPocket');
        const configured = config.get('agentTargets');
        const base = Array.isArray(configured) && configured.length > 0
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
    detectProjectAgentDirs(baseProjectDir) {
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
    scanAllProjectSkills() {
        const folder = vscode.workspace.workspaceFolders?.[0];
        if (!folder)
            return [];
        const detected = this.detectProjectAgentDirs(folder.uri.fsPath);
        const seenDirs = new Set();
        const results = [];
        for (const target of detected) {
            if (!target.exists)
                continue;
            const resolved = path.resolve(target.fullPath).toLowerCase();
            if (seenDirs.has(resolved))
                continue;
            seenDirs.add(resolved);
            const skills = this.scanSkills(target.fullPath, 'project', {
                id: target.id,
                label: target.label,
            });
            results.push(...skills);
        }
        return results.sort((a, b) => {
            const byName = a.name.localeCompare(b.name);
            if (byName !== 0)
                return byName;
            return (a.agentId || '').localeCompare(b.agentId || '');
        });
    }
    scanSkills(targetDir, scope, agentMeta) {
        if (!fs.existsSync(targetDir))
            return [];
        const entries = fs.readdirSync(targetDir, { withFileTypes: true });
        const skills = [];
        for (const entry of entries) {
            const fullPath = path.join(targetDir, entry.name);
            const stat = fs.lstatSync(fullPath);
            const isSymlink = stat.isSymbolicLink();
            if (!entry.isDirectory() && !isSymlink)
                continue;
            const skillFile = path.join(fullPath, 'SKILL.md');
            if (!fs.existsSync(skillFile))
                continue;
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
    parseFrontmatter(content, fallbackName) {
        const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        if (!match)
            return { name: fallbackName, description: '' };
        const yaml = match[1];
        const nameMatch = yaml.match(/^name:\s*(.+)$/m);
        const descMatch = yaml.match(/^description:\s*(.+)$/m);
        return {
            name: nameMatch ? nameMatch[1].trim().replace(/^["']|["']$/g, '') : fallbackName,
            description: descMatch ? descMatch[1].trim().replace(/^["']|["']$/g, '') : '',
        };
    }
    getRegistryPath() {
        return path.join(this.getGlobalDir(), '.skills-pocket.json');
    }
    readRegistry() {
        const regPath = this.getRegistryPath();
        if (!fs.existsSync(regPath))
            return {};
        try {
            const parsed = JSON.parse(fs.readFileSync(regPath, 'utf-8'));
            return parsed && typeof parsed === 'object' ? parsed : {};
        }
        catch {
            return {};
        }
    }
    writeRegistry(data) {
        const globalDir = this.getGlobalDir();
        if (!fs.existsSync(globalDir)) {
            fs.mkdirSync(globalDir, { recursive: true });
        }
        fs.writeFileSync(this.getRegistryPath(), JSON.stringify(data, null, 2), 'utf-8');
    }
    normalizeRecords(rawList) {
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
    getLinkedProjects(skillName) {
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
    recordLink(skillName, record) {
        const data = this.readRegistry();
        const current = this.normalizeRecords(data[skillName] || []);
        const exists = current.some((r) => r.projectDir.toLowerCase() === record.projectDir.toLowerCase() &&
            r.agentId === record.agentId);
        if (!exists) {
            current.push(record);
        }
        data[skillName] = current;
        this.writeRegistry(data);
    }
    removeLinkRecord(skillName, destPath) {
        const data = this.readRegistry();
        if (!data[skillName])
            return;
        const current = this.normalizeRecords(data[skillName]);
        data[skillName] = current.filter((r) => r.projectDir.toLowerCase() !== destPath.toLowerCase());
        this.writeRegistry(data);
    }
    async pickBaseProjectDir() {
        const items = [];
        const currentFolder = vscode.workspace.workspaceFolders?.[0];
        if (currentFolder) {
            const detected = this.detectProjectAgentDirs(currentFolder.uri.fsPath)
                .filter((d) => d.exists)
                .map((d) => d.id);
            items.push({
                label: `$(folder-opened) 目前專案: ${currentFolder.name}`,
                description: detected.length > 0 ? `偵測到: ${detected.join(', ')}` : currentFolder.uri.fsPath,
                detail: currentFolder.uri.fsPath,
                action: 'current',
            });
        }
        items.push({ label: '$(folder) 瀏覽並選擇資料夾 (Pick Folder)...', action: 'browse' }, { label: '$(edit) 手動輸入專案路徑...', action: 'input' });
        const choice = await vscode.window.showQuickPick(items, {
            placeHolder: '選擇要掛載 Skill 的目標專案',
        });
        if (!choice)
            return undefined;
        if (choice.action === 'current' && currentFolder)
            return currentFolder.uri.fsPath;
        if (choice.action === 'browse') {
            const picked = await vscode.window.showOpenDialog({
                canSelectFiles: false,
                canSelectFolders: true,
                canSelectMany: false,
                openLabel: '選擇目標專案資料夾',
            });
            return picked?.[0]?.fsPath;
        }
        if (choice.action === 'input') {
            const input = await vscode.window.showInputBox({
                prompt: '輸入目標專案的完整路徑',
                placeHolder: '例如 D:\\Projects\\my-app',
            });
            return input?.trim() || undefined;
        }
        return undefined;
    }
    async pickTargetAgents(baseProjectDir) {
        const detected = this.detectProjectAgentDirs(baseProjectDir);
        const anyExists = detected.some((d) => d.exists);
        const picks = await vscode.window.showQuickPick(detected.map((t, idx) => ({
            label: `${t.exists ? '$(check-all)' : '$(folder)'} ${t.label}`,
            description: t.projectDir,
            detail: t.exists ? '專案中已偵測到目錄（已預選）' : '尚未建立目錄，勾選後會自動建立',
            picked: anyExists ? t.exists : idx === 0,
            target: t,
        })), {
            placeHolder: '選擇要掛載的 Agent 目標（可多選，Space 勾選、Enter 確認）',
            canPickMany: true,
        });
        return picks ? picks.map((p) => p.target) : [];
    }
    async linkSkillToProject(skill) {
        const baseProjectDir = await this.pickBaseProjectDir();
        if (!baseProjectDir)
            return 0;
        const selectedTargets = await this.pickTargetAgents(baseProjectDir);
        if (selectedTargets.length === 0)
            return 0;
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
        vscode.window.showInformationMessage(linkedCount > 0
            ? `已連結 ${folderName} 到 ${linkedCount} 個 Agent 目錄`
            : `${folderName} 已存在於所選 Agent 目錄中，已同步帳本`);
        return linkedCount;
    }
    unlinkSkillFromProject(skill) {
        if (skill.scope !== 'project')
            return;
        if (skill.isSymlink) {
            fs.unlinkSync(skill.dirPath);
        }
        else {
            fs.rmSync(skill.dirPath, { recursive: true, force: true });
        }
        this.removeLinkRecord(skill.name, skill.dirPath);
        vscode.window.showInformationMessage(`已移除: ${skill.name}${skill.agentLabel ? ` (${skill.agentLabel})` : ''}`);
    }
    toggleDisableSkill(skill) {
        if (skill.scope !== 'project')
            return;
        const parentDir = path.dirname(skill.dirPath);
        const currentName = path.basename(skill.dirPath);
        const isDisabled = currentName.endsWith('.disabled');
        const nextName = isDisabled
            ? currentName.replace(/\.disabled$/, '')
            : `${currentName}.disabled`;
        const nextPath = path.join(parentDir, nextName);
        if (fs.existsSync(nextPath)) {
            vscode.window.showWarningMessage(`無法切換：目標名稱已存在 ${nextName}`);
            return;
        }
        fs.renameSync(skill.dirPath, nextPath);
        const data = this.readRegistry();
        if (data[skill.name]) {
            const current = this.normalizeRecords(data[skill.name]);
            data[skill.name] = current.map((r) => r.projectDir.toLowerCase() === skill.dirPath.toLowerCase()
                ? { ...r, projectDir: nextPath }
                : r);
            this.writeRegistry(data);
        }
        vscode.window.showInformationMessage(`${skill.name} 已${isDisabled ? '重新啟用' : '暫時停用'}`);
    }
    adoptSkillToGlobal(skill) {
        if (skill.scope !== 'project' || skill.isSymlink) {
            vscode.window.showInformationMessage('此 Skill 已經是連結，無需收編。');
            return false;
        }
        const globalDir = this.getGlobalDir();
        if (!fs.existsSync(globalDir)) {
            fs.mkdirSync(globalDir, { recursive: true });
        }
        const folderName = path.basename(skill.dirPath).replace(/\.disabled$/, '');
        const destGlobalPath = path.join(globalDir, folderName);
        if (fs.existsSync(destGlobalPath)) {
            vscode.window.showWarningMessage(`Global Library 中已存在 ${folderName}，請先重新命名或手動合併。`);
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
        vscode.window.showInformationMessage(`已收編 ${skill.name} 到 Global Library 並改為連結`);
        return true;
    }
    async importSkillFromFolder() {
        const picked = await vscode.window.showOpenDialog({
            canSelectFiles: false,
            canSelectFolders: true,
            canSelectMany: false,
            openLabel: '選擇包含 SKILL.md 的資料夾',
        });
        if (!picked || picked.length === 0)
            return false;
        const srcDir = picked[0].fsPath;
        if (!fs.existsSync(path.join(srcDir, 'SKILL.md'))) {
            vscode.window.showWarningMessage('選取的資料夾內找不到 SKILL.md');
            return false;
        }
        const folderName = path.basename(srcDir);
        const destDir = path.join(this.getGlobalDir(), folderName);
        if (fs.existsSync(destDir)) {
            vscode.window.showWarningMessage(`Global Library 已存在 ${folderName}`);
            return false;
        }
        fs.mkdirSync(this.getGlobalDir(), { recursive: true });
        fs.cpSync(srcDir, destDir, { recursive: true });
        vscode.window.showInformationMessage(`已匯入 ${folderName} 到 Global Library`);
        return true;
    }
    async exportSkillToFolder(skill) {
        const picked = await vscode.window.showOpenDialog({
            canSelectFiles: false,
            canSelectFolders: true,
            canSelectMany: false,
            openLabel: '選擇要匯出的目標資料夾',
        });
        if (!picked || picked.length === 0)
            return false;
        const folderName = path.basename(skill.dirPath).replace(/\.disabled$/, '');
        const destDir = path.join(picked[0].fsPath, folderName);
        if (fs.existsSync(destDir)) {
            vscode.window.showWarningMessage(`目標位置已存在 ${folderName}`);
            return false;
        }
        fs.cpSync(skill.dirPath, destDir, { recursive: true });
        vscode.window.showInformationMessage(`已匯出 ${folderName} 至 ${destDir}`);
        return true;
    }
    createSkillTemplate(name) {
        const globalDir = this.getGlobalDir();
        const skillDir = path.join(globalDir, name);
        const skillFile = path.join(skillDir, 'SKILL.md');
        fs.mkdirSync(skillDir, { recursive: true });
        const template = `---
name: ${name}
description: 簡短描述此 Skill 的功能與觸發時機
---

# ${name}

## 目標與規範
- 在這裡定義 Agent 需要遵守的流程與標準
`;
        fs.writeFileSync(skillFile, template, 'utf-8');
        return skillFile;
    }
    unlinkRecord(skillName, record) {
        const targetPath = record.projectDir;
        if (!targetPath)
            return;
        const globalRoot = path.resolve(this.getGlobalDir());
        const resolvedTarget = path.resolve(targetPath);
        // 防呆：絕不允許刪到 Global Library 本身或根目錄
        if (resolvedTarget === globalRoot || path.dirname(resolvedTarget) === resolvedTarget) {
            vscode.window.showWarningMessage(`已略過危險路徑：${targetPath}`);
            return;
        }
        if (fs.existsSync(targetPath)) {
            const stat = fs.lstatSync(targetPath);
            if (stat.isSymbolicLink()) {
                // Windows junction / symlink 與 POSIX symlink 都用 unlinkSync 解除連結
                fs.unlinkSync(targetPath);
            }
            else if (stat.isDirectory()) {
                // 若不是 symlink，再檢查 realpath 是否真的指向 Global Library 內該 Skill，避免誤刪本地獨立專案
                let pointsToGlobalSkill = false;
                try {
                    const realPath = fs.realpathSync(targetPath).toLowerCase();
                    pointsToGlobalSkill = realPath.startsWith(globalRoot.toLowerCase());
                }
                catch {
                    pointsToGlobalSkill = false;
                }
                if (!pointsToGlobalSkill) {
                    vscode.window.showWarningMessage(`目標不是連結且不屬於 Global Library，已略過移除：${targetPath}`);
                    return;
                }
                fs.rmSync(targetPath, { recursive: true, force: true });
            }
            else {
                fs.unlinkSync(targetPath);
            }
        }
        this.removeLinkRecord(skillName, targetPath);
        vscode.window.showInformationMessage(`已解除連結: ${skillName} [${record.agentLabel}]`);
    }
    deleteGlobalSkill(skill) {
        if (skill.scope !== 'global')
            return false;
        const globalRoot = path.resolve(this.getGlobalDir());
        const resolvedTarget = path.resolve(skill.dirPath);
        // 防呆：絕不允許刪到 Global Library 根目錄或外部路徑
        if (resolvedTarget === globalRoot ||
            !resolvedTarget.toLowerCase().startsWith((globalRoot + path.sep).toLowerCase())) {
            vscode.window.showWarningMessage(`已略過非 Global Library 路徑：${skill.dirPath}`);
            return false;
        }
        if (!fs.existsSync(skill.dirPath)) {
            return false;
        }
        fs.rmSync(skill.dirPath, { recursive: true, force: true });
        // 同步清掉帳本中該 Skill 的連結紀錄（不碰各專案實體，只清紀錄；若想連同專案連結一起拔可另外加選項）
        const data = this.readRegistry();
        const folderKey = path.basename(skill.dirPath).replace(/\.disabled$/, '');
        delete data[skill.name];
        delete data[folderKey];
        this.writeRegistry(data);
        vscode.window.showInformationMessage(`已從 Global Library 刪除: ${skill.name}`);
        return true;
    }
}
exports.SkillManager = SkillManager;
//# sourceMappingURL=skillManager.js.map