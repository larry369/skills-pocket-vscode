import * as path from 'path';
import * as vscode from 'vscode';
import { LinkRecord, SkillInfo, SkillManager } from './skillManager';

export type TreeNode = ScopeGroupItem | SkillTreeItem | LinkedTargetItem;

export class ScopeGroupItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly scope: 'global' | 'project',
    public readonly count: number
  ) {
    super(`${label} (${count})`, vscode.TreeItemCollapsibleState.Expanded);
    this.iconPath = new vscode.ThemeIcon(scope === 'project' ? 'folder-opened' : 'globe');
    this.contextValue = scope === 'global' ? 'scopeGroupGlobal' : 'scopeGroupProject';
  }
}

export class LinkedTargetItem extends vscode.TreeItem {
  constructor(
    public readonly skill: SkillInfo,
    public readonly record: LinkRecord
  ) {
    // <project>/.opencode/skills/<skill> -> walk up 4 levels to get <project>
    const projectRoot = path.dirname(
      path.dirname(path.dirname(path.dirname(record.projectDir)))
    );
    const projectName = path.basename(projectRoot) || record.projectDir;

    super(`${projectName} · ${record.agentLabel}`, vscode.TreeItemCollapsibleState.None);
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

export class SkillTreeItem extends vscode.TreeItem {
  constructor(
    public readonly skill: SkillInfo,
    public readonly linkedProjects: LinkRecord[] = []
  ) {
    const collapsible =
      skill.scope === 'global' && linkedProjects.length > 0
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None;

    super(skill.name, collapsible);

    const parts: string[] = [`~${skill.estimatedTokens} tok`];
    if (skill.scope === 'project') {
      if (skill.agentId) parts.push(skill.agentId);
      if (skill.disabled) {
        parts.push('disabled');
      } else if (skill.isSymlink) {
        parts.push('linked');
      } else {
        parts.push('local');
      }
    } else if (skill.scope === 'global' && linkedProjects.length > 0) {
      parts.push(`${linkedProjects.length} link`);
    }

    this.description = parts.join(' · ');

    const lines: string[] = [
      skill.description || 'No description',
      skill.agentLabel ? `Agent: ${skill.agentLabel} (${skill.agentId})` : undefined,
      skill.disabled ? 'Status: Disabled (.disabled)' : undefined,
      `Path: ${skill.dirPath}`,
    ].filter((x): x is string => Boolean(x));

    if (linkedProjects.length > 0) {
      lines.push('Linked targets:');
      for (const rec of linkedProjects) {
        lines.push(`  - [${rec.agentLabel}] ${rec.projectDir}`);
      }
    }
    this.tooltip = lines.join('\n');

    if (skill.scope === 'global') {
      this.contextValue = 'globalSkill';
    } else if (skill.disabled) {
      this.contextValue = 'projectSkillDisabled';
    } else if (!skill.isSymlink) {
      this.contextValue = 'projectSkillLocal';
    } else {
      this.contextValue = 'projectSkill';
    }

    this.iconPath = new vscode.ThemeIcon(
      skill.disabled ? 'circle-slash' : skill.isSymlink ? 'link' : 'file-code'
    );

    this.command = {
      command: 'skillsPocket.openSkillFile',
      title: 'Open SKILL.md',
      arguments: [skill],
    };
  }
}

export class SkillTreeProvider implements vscode.TreeDataProvider<TreeNode> {
  private _onDidChangeTreeData = new vscode.EventEmitter<TreeNode | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly manager: SkillManager) {}

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: TreeNode): vscode.TreeItem {
    return element;
  }

  getChildren(element?: TreeNode): TreeNode[] {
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
        return element.linkedProjects.map(
          (rec) => new LinkedTargetItem(element.skill, rec)
        );
      }
      return [];
    }

    return [];
  }
}