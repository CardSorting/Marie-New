import * as vscode from "vscode";
import * as fs from "fs/promises";
import * as path from "path";
import { exec } from "child_process";
import { promisify } from "util";
import { getErrorMessage } from "../utils/ErrorUtils";

const execAsync = promisify(exec);

export async function getStagedDiff(cwd: string): Promise<string> {
    try {
        const { stdout } = await execAsync("git diff --cached", { cwd });
        if (!stdout.trim()) {
            return "No staged changes found. Please stage your changes using 'git add' first.";
        }
        return stdout;
    } catch (error: unknown) {
        return `Error getting git diff: ${getErrorMessage(error)}. Are you in a git repository?`;
    }
}

export async function logReflection(message: string): Promise<void> {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) return;

    const journalPath = path.join(workspaceFolders[0].uri.fsPath, "JOURNAL.md");
    const date = new Date().toISOString().split('T')[0];
    const time = new Date().toLocaleTimeString();

    const entry = `\n### ${date} ${time}\n${message}\n`;

    try {
        await fs.appendFile(journalPath, entry, "utf-8");
    } catch (e) {
        // If file doesn't exist, create it with header
        const header = "# Code Journal 📓\n\nA space for reflection, ideas, and mindfulness.\n";
        await fs.writeFile(journalPath, header + entry, "utf-8");
    }
}
