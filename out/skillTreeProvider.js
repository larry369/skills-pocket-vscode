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
exports.SkillTreeProvider = exports.SkillTreeItem = exports.LinkedTargetItem = exports.ScopeGroupItem = void 0;
const path = __importStar(require("path"));
const vscode = __importStar(require("vscode"));
class ScopeGroupItem extends vscode.TreeItem {
    label;
    scope;
    count;
    constructor(label, scope, count) {
        super(`${label} (${count})`, vscode.TreeItemCollapsibleState.Expanded);
        this.label = label;
        this.scope = scope;
        this.count = count;
        this.iconPath = new vscode.ThemeIcon(scope === 'project' ? 'folder-opened' : 'globe');
        this.contextValue = scope === 'global' ? 'scopeGroupGlobal' : 'scopeGroupProject';
    }
}
exports.ScopeGroupItem = ScopeGroupItem;
class LinkedTargetItem extends vscode.TreeItem {
    skill;
    record;
    constructor(skill, record) {
        // <project>/.opencode/skills/<skill> -> walk up 4 levels to get <project>
        const projectRoot = path.dirname(path.dirname(path.dirname(path.dirname(record.projectDir))));
        const projectName = path.basename(projectRoot) || record.projectDir;
        super(`${projectName} · ${record.agentLabel}`, vscode.TreeItemCollapsibleState.None);
        this.skill = skill;
        this.record = record;
        this.description = record.projectDir;
        this.tooltip = [
            `Skill: ${skill.name}`,
            `Agent: ${record.agentLabel} (${record.agentId})`,
            `Link path: ${record.projectDir}`,
        ].join('\n');
        this.iconPath = new vscode.ThemeIcon('folder-library');
        this.contextValue = 'linkedTarget';
    }
}
exports.LinkedTargetItem = LinkedTargetItem;
class SkillTreeItem extends vscode.TreeItem {
    skill;
    linkedProjects;
    constructor(skill, linkedProjects = []) {
        const collapsible = skill.scope === 'global' && linkedProjects.length > 0
            ? vscode.TreeItemCollapsibleState.Collapsed
            : vscode.TreeItemCollapsibleState.None;
        super(skill.name, collapsible);
        this.skill = skill;
        this.linkedProjects = linkedProjects;
        const parts = [`~${skill.estimatedTokens} tok`];
        if (skill.scope === 'project') {
            if (skill.agentId)
                parts.push(skill.agentId);
            if (skill.disabled) {
                parts.push('disabled');
            }
            else if (skill.isSymlink) {
                parts.push('linked');
            }
            else {
                parts.push('local');
            }
        }
        else if (skill.scope === 'global' && linkedProjects.length > 0) {
            parts.push(`${linkedProjects.length} link`);
        }
        this.description = parts.join(' · ');
        const lines = [
            skill.description || 'No description',
            skill.agentLabel ? `Agent: ${skill.agentLabel} (${skill.agentId})` : undefined,
            skill.disabled ? 'Status: Disabled (.disabled)' : undefined,
            `Path: ${skill.dirPath}`,
        ].filter((x) => Boolean(x));
        if (linkedProjects.length > 0) {
            lines.push('Linked targets:');
            for (const rec of linkedProjects) {
                lines.push(`  - [${rec.agentLabel}] ${rec.projectDir}`);
            }
        }
        this.tooltip = lines.join('\n');
        if (skill.scope === 'global') {
            this.contextValue = 'globalSkill';
        }
        else if (skill.disabled) {
            this.contextValue = 'projectSkillDisabled';
        }
        else if (!skill.isSymlink) {
            this.contextValue = 'projectSkillLocal';
        }
        else {
            this.contextValue = 'projectSkill';
        }
        this.iconPath = new vscode.ThemeIcon(skill.disabled ? 'circle-slash' : skill.isSymlink ? 'link' : 'file-code');
        this.command = {
            command: 'skillsPocket.openSkillFile',
            title: 'Open SKILL.md',
            arguments: [skill],
        };
    }
}
exports.SkillTreeItem = SkillTreeItem;
class SkillTreeProvider {
    manager;
    _onDidChangeTreeData = new vscode.EventEmitter();
    onDidChangeTreeData = this._onDidChangeTreeData.event;
    constructor(manager) {
        this.manager = manager;
    }
    refresh() {
        this._onDidChangeTreeData.fire();
    }
    getTreeItem(element) {
        return element;
    }
    getChildren(element) {
        if (!element) {
            const projectSkills = this.manager.scanAllProjectSkills();
            const globalSkills = this.manager.scanSkills(this.manager.getGlobalDir(), 'global');
            return [
                new ScopeGroupItem('Project Skills', 'project', projectSkills.length),
                new ScopeGroupItem('Global Library', 'global', globalSkills.length),
            ];
        }
        if (element instanceof ScopeGroupItem) {
            if (element.scope === 'project') {
                return this.manager.scanAllProjectSkills().map((s) => new SkillTreeItem(s));
            }
            return this.manager.scanSkills(this.manager.getGlobalDir(), 'global').map((s) => {
                const linkedProjects = this.manager.getLinkedProjects(s.name);
                return new SkillTreeItem(s, linkedProjects);
            });
        }
        if (element instanceof SkillTreeItem) {
            if (element.skill.scope === 'global' && element.linkedProjects.length > 0) {
                return element.linkedProjects.map((rec) => new LinkedTargetItem(element.skill, rec));
            }
            return [];
        }
        return [];
    }
}
exports.SkillTreeProvider = SkillTreeProvider;
//# sourceMappingURL=skillTreeProvider.js.map