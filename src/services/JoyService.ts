import * as vscode from 'vscode';
import { checkCodeHealth, HealthReport } from '../plumbing/analysis/CodeHealthService';

import { JoyLogService } from './JoyLogService';

export class JoyService {
    private statusBarItem: vscode.StatusBarItem;
    private onJoyScoreChange?: (score: number, status: string, tips: string[]) => void;
    private intention: string | null = null;
    private _lastProjectScore: number | null = null;

    constructor(
        private readonly context: vscode.ExtensionContext,
        private readonly joyLog: JoyLogService
    ) {
        this.statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
        context.subscriptions.push(this.statusBarItem);

        // Update when active editor changes
        context.subscriptions.push(
            vscode.window.onDidChangeActiveTextEditor(() => this.updateJoyStatus())
        );

        // Update when document is saved
        context.subscriptions.push(
            vscode.workspace.onDidSaveTextDocument(() => this.updateJoyStatus())
        );

        this.updateJoyStatus();
    }

    public setOnJoyScoreChange(callback: (score: number, status: string, tips: string[]) => void) {
        this.onJoyScoreChange = callback;
    }

    public setIntention(intention: string) {
        this.intention = intention;
        this.updateJoyStatus();
    }

    public async getProjectHealth() {
        const files = await vscode.workspace.findFiles('**/*.{ts,js,tsx,jsx}', '**/node_modules/**');
        let totalScore = 0;
        let fileCount = 0;

        for (const file of files.slice(0, 20)) { // Limit for performance
            try {
                const healthJson = await checkCodeHealth(file.fsPath);
                const health: HealthReport = JSON.parse(healthJson);
                totalScore += health.joyScore;
                fileCount++;
            } catch (e) { }
        }

        const average = fileCount > 0 ? Math.round(totalScore / fileCount) : 100;

        // Detect project-wide improvement
        if (this._lastProjectScore !== null && average > this._lastProjectScore) {
            await this.joyLog.addAchievement(`Project health improved to ${average}! ✨`, 50);
        }
        this._lastProjectScore = average;

        return {
            average,
            fileCount,
            log: this.joyLog.getLog()
        };
    }

    private async updateJoyStatus() {
        const editor = vscode.window.activeTextEditor;

        // Base text
        let text = "";
        let tooltip = "";

        // If we have an intention, it takes precedence or shares space
        if (this.intention) {
            text = `$(heart) Intention: ${this.intention} `;
            tooltip += `Current Intention: ${this.intention}\n\n`;
        }

        if (!editor) {
            if (this.intention) {
                this.statusBarItem.text = text;
                this.statusBarItem.tooltip = tooltip;
                this.statusBarItem.show();
            } else {
                this.statusBarItem.hide();
            }
            return;
        }

        const doc = editor.document;
        // Only check supported files for Joy Score
        if (doc.uri.scheme === 'file' && this.isSupportedFile(doc.fileName)) {
            try {
                const healthJson = await checkCodeHealth(doc.fileName);
                const health: HealthReport = JSON.parse(healthJson);

                const score = health.joyScore;

                // Track small improvements as achievements
                if (score === 100) {
                    await this.joyLog.addAchievement(`Reached 100% Joy in ${vscode.workspace.asRelativePath(doc.fileName)}! ❤️`, 20);
                }

                let icon = "$(sparkle)";

                if (score === 100) icon = "$(heart)";
                else if (score >= 80) icon = "$(sparkle)";
                else if (score >= 50) icon = "$(warning)";
                else icon = "$(trash)";

                text += `${icon} Joy: ${score}`;
                tooltip += `Joy Status: ${health.joyStatus}\n\n${health.tips.join('\n')}`;

                if (this.onJoyScoreChange) {
                    this.onJoyScoreChange(score, health.joyStatus, health.tips);
                }
            } catch (e) {
                // Ignore errors
            }
        }

        if (text) {
            this.statusBarItem.text = text;
            this.statusBarItem.tooltip = tooltip;
            this.statusBarItem.show();
        } else {
            this.statusBarItem.hide();
        }
    }

    private isSupportedFile(fileName: string): boolean {
        return fileName.endsWith('.ts') ||
            fileName.endsWith('.js') ||
            fileName.endsWith('.tsx') ||
            fileName.endsWith('.jsx');
    }
}
