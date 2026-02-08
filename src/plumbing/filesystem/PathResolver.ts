import * as vscode from "vscode";
import * as path from "path";

/**
 * Resolves a file path to a VS Code URI.
 * Handles both absolute paths and workspace-relative paths.
 */
export function resolvePath(p: string): vscode.Uri {
    if (path.isAbsolute(p)) {
        return vscode.Uri.file(p);
    }

    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (workspaceFolders && workspaceFolders.length > 0) {
        return vscode.Uri.joinPath(workspaceFolders[0].uri, p);
    }

    // Fallback if no workspace is open
    return vscode.Uri.file(p);
}
