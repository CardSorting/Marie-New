import * as vscode from 'vscode';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

// Patterns that usually indicate an interactive or blocking command
const INTERACTIVE_PATTERNS = [
    /\bnpm\s+init\b(?!.*-y)/,
    /\bgit\s+commit\b(?!.*-m)/,
    /\bgit\s+push\b/, // Might ask for credentials
    /\bnanoid\b/,
    /\bvi(m)?\b/,
    /\bnano\b/,
    /\bpython\b(?!.*-c)/,
    /\bnode\b(?!.*-e)/
];

const MAX_OUTPUT_LENGTH = 10000; // ~10KB limit for context safety

export class TerminalService {
    private static terminal: vscode.Terminal | undefined;

    private static getTerminal(): vscode.Terminal {
        if (this.terminal && !this.terminal.exitStatus) {
            return this.terminal;
        }
        this.terminal = vscode.window.createTerminal("Marie's Workshop");
        return this.terminal;
    }

    public static async runCommand(command: string): Promise<string> {
        // 1. Interactive Check
        if (INTERACTIVE_PATTERNS.some(p => p.test(command))) {
            return `Error: Command '${command}' appears to be interactive or potentially blocking. Please use non-interactive flags (e.g., -y, -m) or run it manually.`;
        }

        // 2. Show in terminal for user visibility
        const terminal = this.getTerminal();
        terminal.show();
        terminal.sendText(command);

        const rootPath = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
        const shell = process.env.SHELL || '/bin/sh';

        try {
            // 3. Capture output with login shell to ensure env vars are loaded
            const { stdout, stderr } = await execAsync(command, {
                cwd: rootPath,
                shell: shell,
                timeout: 120000 // 2 minutes
            });

            let result = `Command executed successfully (Exit Code: 0). ✨\n\n`;

            const formatOutput = (text: string, label: string) => {
                if (!text) return "";
                const stripAnsi = (t: string) => t.replace(/[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g, '');
                let content = stripAnsi(text);
                if (content.length > MAX_OUTPUT_LENGTH) {
                    content = `... [Truncated for brevity] ...\n` + content.substring(content.length - MAX_OUTPUT_LENGTH);
                }
                return `**${label}:**\n\`\`\`\n${content}\n\`\`\`\n`;
            };

            result += formatOutput(stdout, "Output");
            result += formatOutput(stderr, "Errors/Warnings");

            return result || "Command completed with no output.";
        } catch (error: any) {
            const errStderr = error.stderr || "";
            const exitCode = error.code !== undefined ? error.code : "unknown";
            let errorMsg = error.message;

            const stripAnsi = (t: string) => t.replace(/[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g, '');
            let cleanedStderr = stripAnsi(errStderr);

            if (cleanedStderr.length > MAX_OUTPUT_LENGTH) {
                cleanedStderr = `... [Truncated] ...\n` + cleanedStderr.substring(cleanedStderr.length - MAX_OUTPUT_LENGTH);
            }

            return `Command failed (Exit Code: ${exitCode}): ${error.message}\n${cleanedStderr ? `**Error Output:**\n\`\`\`\n${cleanedStderr}\n\`\`\`` : ""}`;
        }
    }
}
