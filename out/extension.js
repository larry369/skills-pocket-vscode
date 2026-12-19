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
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const skillManager_1 = require("./skillManager");
const skillTreeProvider_1 = require("./skillTreeProvider");
function activate(context) {
    const manager = new skillManager_1.SkillManager();
    const provider = new skillTreeProvider_1.SkillTreeProvider(manager);
    vscode.window.registerTreeDataProvider('skillsPocketView', provider);
    context.subscriptions.push(vscode.commands.registerCommand('skillsPocket.refresh', () => provider.refresh()), vscode.commands.registerCommand('skillsPocket.openSkillFile', async (skill) => {
        const doc = await vscode.workspace.openTextDocument(skill.skillFilePath);
        await vscode.window.showTextDocument(doc);
    }), vscode.commands.registerCommand('skillsPocket.linkToProject', async (item) => {
        await manager.linkSkillToProject(item.skill);
        provider.refresh();
    }), vscode.commands.registerCommand('skillsPocket.unlinkFromProject', (item) => {
        if (item instanceof skillTreeProvider_1.LinkedTargetItem) {
            manager.unlinkRecord(item.skill.name, item.record);
        }
        else {
            manager.unlinkSkillFromProject(item.skill);
        }
        provider.refresh();
    }), vscode.commands.registerCommand('skillsPocket.deleteGlobalSkill', async (item) => {
        const skill = item.skill;
        const linkedCount = manager.getLinkedProjects(skill.name).length;
        const detail = linkedCount > 0
            ? `This skill still has ${linkedCount} link record(s) (project folders will not be deleted, but links will break).\nPath: ${skill.dirPath}`
            : `Path: ${skill.dirPath}`;
        const choice = await vscode.window.showWarningMessage(`Permanently delete "${skill.name}" from Global Library?`, { modal: true, detail }, 'Delete Permanently');
        if (choice !== 'Delete Permanently')
            return;
        manager.deleteGlobalSkill(skill);
        provider.refresh();
    }), vscode.commands.registerCommand('skillsPocket.toggleDisable', (item) => {
        manager.toggleDisableSkill(item.skill);
        provider.refresh();
    }), vscode.commands.registerCommand('skillsPocket.adoptToGlobal', (item) => {
        manager.adoptSkillToGlobal(item.skill);
        provider.refresh();
    }), vscode.commands.registerCommand('skillsPocket.importFromFolder', async () => {
        await manager.importSkillFromFolder();
        provider.refresh();
    }), vscode.commands.registerCommand('skillsPocket.exportToFolder', async (item) => {
        await manager.exportSkillToFolder(item.skill);
    }), vscode.commands.registerCommand('skillsPocket.editAgentTargets', async () => {
        await vscode.commands.executeCommand('workbench.action.openSettingsJson', {
            revealSetting: { key: 'skillsPocket.agentTargets', edit: true },
        });
    }), vscode.commands.registerCommand('skillsPocket.createSkill', async () => {
        const name = await vscode.window.showInputBox({
            prompt: 'Enter new skill folder name (kebab-case)',
            placeHolder: 'e.g. code-reviewer',
        });
        if (!name)
            return;
        const filePath = manager.createSkillTemplate(name.trim());
        provider.refresh();
        const doc = await vscode.workspace.openTextDocument(filePath);
        await vscode.window.showTextDocument(doc);
    }), vscode.commands.registerCommand('skillsPocket.quickPick', async () => {
        const globalSkills = manager.scanSkills(manager.getGlobalDir(), 'global');
        if (globalSkills.length === 0) {
            vscode.window.showInformationMessage(`No skills found in ${manager.getGlobalDir()}`);
            return;
        }
        const selected = await vscode.window.showQuickPick(globalSkills.map((s) => ({
            label: `$(file-code) ${s.name}`,
            description: `~${s.estimatedTokens} tok`,
            detail: s.description || s.dirPath,
            skill: s,
        })), {
            placeHolder: 'Search Global Skills...',
            matchOnDescription: true,
            matchOnDetail: true,
        });
        if (!selected)
            return;
        const action = await vscode.window.showQuickPick([
            { label: '$(link) Link to Project...', action: 'link' },
            { label: '$(go-to-file) Open SKILL.md', action: 'open' },
        ], { placeHolder: `Actions for ${selected.skill.name}` });
        if (!action)
            return;
        if (action.action === 'link') {
            await manager.linkSkillToProject(selected.skill);
            provider.refresh();
        }
        else {
            const doc = await vscode.workspace.openTextDocument(selected.skill.skillFilePath);
            await vscode.window.showTextDocument(doc);
        }
    }));
}
function deactivate() { }
//# sourceMappingURL=extension.js.map