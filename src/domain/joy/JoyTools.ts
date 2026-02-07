import * as vscode from "vscode";
import * as fs from "fs/promises";
import * as path from "path";
import { ConfigService } from "../../infrastructure/config/ConfigService";
import { checkCodeHealth, HealthReport } from "../../plumbing/analysis/CodeHealthService";

export async function logGratitude(message: string): Promise<void> {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) return;

    const gratitudePath = path.join(workspaceFolders[0].uri.fsPath, "GRATITUDE.md");
    const date = new Date().toISOString().split('T')[0];
    const entry = `- **${date}**: ${message}\n`;

    try {
        await fs.appendFile(gratitudePath, entry, "utf-8");
    } catch (e) {
        // If file doesn't exist, create it with header
        const header = "# Gratitude Journal\n\nA record of things that have served their purpose and passed on.\n\n";
        await fs.writeFile(gratitudePath, header + entry, "utf-8");
    }
}

export async function generateJoyDashboard(rootPath: string): Promise<string> {
    const files = await getAllFiles(rootPath);
    let totalScore = 0;
    let scoredFiles = 0;
    const hallOfFame: string[] = [];
    const needsCare: string[] = [];

    for (const file of files) {
        if (file.includes('node_modules') || file.includes('.git') || file.includes('dist')) continue;

        if (file.endsWith('.ts') || file.endsWith('.js') || file.endsWith('.tsx') || file.endsWith('.jsx')) {
            try {
                const healthJson = await checkCodeHealth(file);
                const health: HealthReport = JSON.parse(healthJson);

                totalScore += health.joyScore;
                scoredFiles++;

                if (health.joyScore === 100) {
                    hallOfFame.push(`- 🏆 **${path.basename(file)}**`);
                } else if (health.joyScore < 50) {
                    needsCare.push(`- ❤️‍🩹 **${path.basename(file)}** (Score: ${health.joyScore})`);
                }
            } catch (e) { }
        }
    }

    const avgScore = scoredFiles > 0 ? Math.round(totalScore / scoredFiles) : 0;

    // Read Logic for Journals
    const getRecentLines = async (filename: string, count: number): Promise<string[]> => {
        try {
            const content = await fs.readFile(path.join(rootPath, filename), 'utf-8');
            const lines = content.split('\n').filter(l => l.trim().length > 0 && !l.startsWith('#'));
            return lines.slice(-count);
        } catch {
            return ["*No entries yet.*"];
        }
    };

    const recentGratitude = await getRecentLines("GRATITUDE.md", 3);
    const recentReflections = await getRecentLines("JOURNAL.md", 3);

    let output = `# Joy Dashboard 🌟\n\n`;
    output += `**Workspace Joy Score**: ${avgScore}/100\n\n`;

    if (avgScore >= 90) output += `*Your workspace is radiating joy!* ✨\n\n`;
    else if (avgScore >= 70) output += `*A tidy and functional space. Keep going!* 🌿\n\n`;
    else output += `*Your workspace needs some love and attention.* ❤️\n\n`;

    output += `## 🏆 Hall of Fame (Perfect Score)\n${hallOfFame.length > 0 ? hallOfFame.join('\n') : '*No perfect files yet. Keep polishing!*'}\n\n`;

    output += `## ❤️‍🩹 Needs Care (Score < 50)\n${needsCare.length > 0 ? needsCare.join('\n') : '*Everything is in decent shape!*'}\n\n`;

    output += `## 🙏 Recent Gratitude\n${recentGratitude.join('\n')}\n\n`;
    output += `## 📓 Recent Reflections\n${recentReflections.join('\n')}\n`;

    const dashboardPath = path.join(rootPath, "JOY.md");
    await fs.writeFile(dashboardPath, output, "utf-8");

    return `Joy Dashboard generated at ${dashboardPath}`;
}

export async function cherishFile(filePath: string): Promise<string> {
    const now = new Date();
    await fs.utimes(filePath, now, now);
    return `File '${path.basename(filePath)}' has been cherished. It is deemed active and sparks joy.`;
}

export async function foldCode(filePath: string): Promise<string> {
    const uri = vscode.Uri.file(filePath);
    try {
        const doc = await vscode.workspace.openTextDocument(uri);
        const editor = await vscode.window.showTextDocument(doc);

        // The Art of Folding: Organize Imports then Format
        await vscode.commands.executeCommand('editor.action.organizeImports');
        await vscode.commands.executeCommand('editor.action.formatDocument');
        await doc.save();

        // Close the editor to keep the space tidy (optional, but nice)
        await vscode.commands.executeCommand('workbench.action.closeActiveEditor');

        return `File '${path.basename(filePath)}' has been folded neatly.`;
    } catch (e: any) {
        return `Could not fold '${path.basename(filePath)}': ${e.message}`;
    }
}

export async function generateTidyChecklist(rootPath: string): Promise<string> {
    const files = await getAllFiles(rootPath);

    const clothes: string[] = []; // Source code
    const papers: string[] = []; // Docs
    const komono: string[] = []; // Config/Misc
    const sentimental: string[] = []; // Aged files (> 90 days)

    const now = new Date();
    const SENTIMENTAL_AGE_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

    let output = "# Tidying Checklist 🧹\n\n";

    for (const file of files) {
        if (file.includes('node_modules') || file.includes('.git') || file.includes('dist')) continue;

        // Check for Sentimental items (Age)
        try {
            const stats = await fs.stat(file);
            const age = now.getTime() - stats.mtime.getTime();
            if (age > SENTIMENTAL_AGE_MS) {
                sentimental.push(`- [ ] **${path.basename(file)}** (Last modified: ${stats.mtime.toISOString().split('T')[0]})`);
            }
        } catch (e) { }

        if (file.endsWith('.ts') || file.endsWith('.js') || file.endsWith('.tsx') || file.endsWith('.jsx')) {
            // Check joy score for source code
            try {
                const healthJson = await checkCodeHealth(file);
                const health: HealthReport = JSON.parse(healthJson);

                if (health.joyScore < 80) {
                    clothes.push(`- [ ] **${path.basename(file)}** (Score: ${health.joyScore}): ${health.joyStatus}`);
                }
            } catch (e) { }
        } else if (file.endsWith('.md') || file.endsWith('.txt')) {
            papers.push(`- [ ] ${path.basename(file)}`);
        } else if (file.endsWith('.json') || file.endsWith('.config.js')) {
            komono.push(`- [ ] ${path.basename(file)}`);
        }
    }

    if (clothes.length > 0) {
        output += "## 👕 Clothes (Source Code)\n*Focus on files with low Joy Scores.*\n";
        output += clothes.join('\n') + "\n\n";
    }

    if (papers.length > 0) {
        output += "## 📄 Papers (Documentation)\n*Ensure these are up to date.*\n";
        output += papers.join('\n') + "\n\n";
    }

    if (komono.length > 0) {
        output += "## 🧶 Komono (Config & Misc)\n*Is this configuration still essential?*\n";
        output += komono.join('\n') + "\n\n";
    }

    if (sentimental.length > 0) {
        output += "## 🧸 Sentimental (Legacy)\n*These items haven't been touched in over 90 days. Do they still serve a purpose?*\n";
        output += sentimental.join('\n') + "\n\n";
    }

    if (clothes.length === 0 && papers.length === 0 && komono.length === 0 && sentimental.length === 0) {
        output += "Your workspace is pristine! ✨";
    }

    const tidyPath = path.join(rootPath, "TIDYING.md");
    await fs.writeFile(tidyPath, output, "utf-8");

    return `Tidy checklist generated at ${tidyPath}`;
}

async function getAllFiles(dir: string): Promise<string[]> {
    const results: string[] = [];
    const excludedDirs = new Set(ConfigService.getExcludedFiles());

    async function scan(directory: string) {
        const entries = await fs.readdir(directory, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = path.join(directory, entry.name);
            if (entry.isDirectory()) {
                if (!excludedDirs.has(entry.name)) {
                    await scan(fullPath);
                }
            } else {
                results.push(fullPath);
            }
        }
    }

    await scan(dir);
    return results;
}
