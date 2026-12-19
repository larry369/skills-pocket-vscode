import * as vscode from 'vscode';
import { SkillInfo, SkillManager } from './skillManager';
import { LinkedTargetItem, SkillTreeItem, SkillTreeProvider } from './skillTreeProvider';

export function activate(context: vscode.ExtensionContext) {
  const manager = new SkillManager();
  const provider = new SkillTreeProvider(manager);

  vscode.window.registerTreeDataProvider('skillsPocketView', provider);

  context.subscriptions.push(
    vscode.commands.registerCommand('skillsPocket.refresh', () => provider.refresh()),

    vscode.commands.registerCommand('skillsPocket.openSkillFile', async (skill: SkillInfo) => {
      const doc = await vscode.workspace.openTextDocument(skill.skillFilePath);
      await vscode.window.showTextDocument(doc);
    }),

    vscode.commands.registerCommand('skillsPocket.linkToProject', async (item: SkillTreeItem) => {
      await manager.linkSkillToProject(item.skill);
      provider.refresh();
    }),

    vscode.commands.registerCommand(
      'skillsPocket.unlinkFromProject',
      (item: SkillTreeItem | LinkedTargetItem) => {
        if (item instanceof LinkedTargetItem) {
          manager.unlinkRecord(item.skill.name, item.record);
        } else {
          manager.unlinkSkillFromProject(item.skill);
        }
        provider.refresh();
      }
    ),

    vscode.commands.registerCommand(
      'skillsPocket.deleteGlobalSkill',
      async (item: SkillTreeItem) => {
        const skill = item.skill;
        const linkedCount = manager.getLinkedProjects(skill.name).length;

        const detail =
          linkedCount > 0
            ? `This skill still has ${linkedCount} link record(s) (project folders will not be deleted, but links will break).\nPath: ${skill.dirPath}`
            : `Path: ${skill.dirPath}`;

        const choice = await vscode.window.showWarningMessage(
          `Permanently delete "${skill.name}" from Global Library?`,
          { modal: true, detail },
          'Delete Permanently'
        );

        if (choice !== 'Delete Permanently') return;

        manager.deleteGlobalSkill(skill);
        provider.refresh();
      }
    ),

    vscode.commands.registerCommand('skillsPocket.toggleDisable', (item: SkillTreeItem) => {
      manager.toggleDisableSkill(item.skill);
      provider.refresh();
    }),

    vscode.commands.registerCommand('skillsPocket.adoptToGlobal', (item: SkillTreeItem) => {
      manager.adoptSkillToGlobal(item.skill);
      provider.refresh();
    }),

    vscode.commands.registerCommand('skillsPocket.importFromFolder', async () => {
      await manager.importSkillFromFolder();
      provider.refresh();
    }),

    vscode.commands.registerCommand('skillsPocket.exportToFolder', async (item: SkillTreeItem) => {
      await manager.exportSkillToFolder(item.skill);
    }),

    vscode.commands.registerCommand('skillsPocket.editAgentTargets', async () => {
      await vscode.commands.executeCommand('workbench.action.openSettingsJson', {
        revealSetting: { key: 'skillsPocket.agentTargets', edit: true },
      });
    }),

    vscode.commands.registerCommand('skillsPocket.createSkill', async () => {
      const name = await vscode.window.showInputBox({
        prompt: 'Enter new skill folder name (kebab-case)',
        placeHolder: 'e.g. code-reviewer',
      });
      if (!name) return;

      const filePath = manager.createSkillTemplate(name.trim());
      provider.refresh();
      const doc = await vscode.workspace.openTextDocument(filePath);
      await vscode.window.showTextDocument(doc);
    }),

    vscode.commands.registerCommand('skillsPocket.quickPick', async () => {
      const globalSkills = manager.scanSkills(manager.getGlobalDir(), 'global');
      if (globalSkills.length === 0) {
        vscode.window.showInformationMessage(`No skills found in ${manager.getGlobalDir()}`);
        return;
      }

      const selected = await vscode.window.showQuickPick(
        globalSkills.map((s) => ({
          label: `$(file-code) ${s.name}`,
          description: `~${s.estimatedTokens} tok`,
          detail: s.description || s.dirPath,
          skill: s,
        })),
        {
          placeHolder: 'Search Global Skills...',
          matchOnDescription: true,
          matchOnDetail: true,
        }
      );

      if (!selected) return;

      const action = await vscode.window.showQuickPick(
        [
          { label: '$(link) Link to Project...', action: 'link' },
          { label: '$(go-to-file) Open SKILL.md', action: 'open' },
        ],
        { placeHolder: `Actions for ${selected.skill.name}` }
      );

      if (!action) return;

      if (action.action === 'link') {
        await manager.linkSkillToProject(selected.skill);
        provider.refresh();
      } else {
        const doc = await vscode.workspace.openTextDocument(selected.skill.skillFilePath);
        await vscode.window.showTextDocument(doc);
      }
    })
  );
}

export function deactivate() {}