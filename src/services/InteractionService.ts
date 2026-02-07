import * as vscode from 'vscode';
import { ConfigService } from '../infrastructure/config/ConfigService';

export class InteractionService {
    static async requestPermission(toolName: string, args: any): Promise<boolean> {
        const requireApproval = ConfigService.getRequireApproval();

        if (!requireApproval) {
            return true;
        }

        // Format a nice message for the user
        let message = `Marie wants to execute: ${toolName}`;
        let detail = JSON.stringify(args, null, 2);

        // Simplify detail for common tools for better readability
        if (toolName === 'write_file' || toolName === 'replace_in_file') {
            message = `Marie wants to modify: ${args.path}`;
        } else if (toolName === 'execute_command') {
            message = `Marie wants to run: ${args.command}`;
        }

        const choice = await vscode.window.showInformationMessage(
            message,
            { modal: true, detail: `Arguments:\n${detail}` },
            "Allow",
            "Deny"
        );

        return choice === "Allow";
    }
}
