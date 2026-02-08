import * as vscode from "vscode";
import { ConfigService } from "../../infrastructure/config/ConfigService";
import { resolvePath } from "./PathResolver";
import { DecorationService } from "../ui/DecorationService";

const textDecoder = new TextDecoder();

export async function readFile(filePath: string): Promise<string> {
    const uri = resolvePath(filePath);
    try {
        const uint8Array = await vscode.workspace.fs.readFile(uri);
        return textDecoder.decode(uint8Array);
    } catch (error) {
        throw new Error(`Failed to read file ${filePath}: ${error}`);
    }
}

export async function writeFile(filePath: string, content: string): Promise<void> {
    const uri = resolvePath(filePath);
    console.log(`[FileService] writeFile called with path: ${filePath}, resolved URI: ${uri.fsPath}`);

    try {
        // Ensure the parent directory exists
        const parentDir = vscode.Uri.file(uri.fsPath.substring(0, uri.fsPath.lastIndexOf('/')));
        try {
            await vscode.workspace.fs.stat(parentDir);
        } catch {
            console.log(`[FileService] Parent directory doesn't exist, creating: ${parentDir.fsPath}`);
            await vscode.workspace.fs.createDirectory(parentDir);
        }

        // Write directly to the filesystem using vscode.workspace.fs
        const encoder = new TextEncoder();
        console.log(`[FileService] Writing ${content.length} bytes to ${uri.fsPath}`);
        await vscode.workspace.fs.writeFile(uri, encoder.encode(content));
        console.log(`[FileService] Write completed successfully`);

        // Verify the file was written
        const stat = await vscode.workspace.fs.stat(uri);
        console.log(`[FileService] File stat after write: size=${stat.size}, type=${stat.type}`);

        // Open the document and show it to the user
        const doc = await vscode.workspace.openTextDocument(uri);
        const editor = await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.Active });

        // Highlight the new content
        const firstLine = doc.lineAt(0);
        const lastLine = doc.lineAt(doc.lineCount - 1);
        const range = new vscode.Range(firstLine.range.start, lastLine.range.end);

        editor.revealRange(range, vscode.TextEditorRevealType.Default);
        DecorationService.decorateCreation(editor, range);

    } catch (error) {
        console.error(`[FileService] Error writing file: ${error}`);
        throw new Error(`Failed to write file ${filePath}: ${error}`);
    }
}

export async function deleteFile(filePath: string): Promise<void> {
    const uri = resolvePath(filePath);
    try {
        const edit = new vscode.WorkspaceEdit();
        edit.deleteFile(uri, { ignoreIfNotExists: true, recursive: true });

        const success = await vscode.workspace.applyEdit(edit);
        if (!success) {
            throw new Error(`VS Code failed to apply WorkspaceEdit (delete) for ${filePath}`);
        }
    } catch (error) {
        throw new Error(`Failed to delete file ${filePath}: ${error}`);
    }
}

const MAX_SEARCH_MATCHES = 50;

/**
 * Searches for a string within files in a given directory.
 * NOTE: This implementation traverses the directory manually. 
 * For simple filename searches, vscode.workspace.findFiles is preferred.
 */
export async function searchFiles(query: string, searchPath: string): Promise<string> {
    const startUri = resolvePath(searchPath);
    const results: string[] = [];

    // Get exclusions dynamically from ConfigService
    const excludedDirs = new Set(ConfigService.getExcludedFiles());

    async function searchDir(dirUri: vscode.Uri) {
        if (results.length >= MAX_SEARCH_MATCHES) return;

        let entries: [string, vscode.FileType][];
        try {
            entries = await vscode.workspace.fs.readDirectory(dirUri);
        } catch (error) {
            return; // Access denied or other error
        }

        for (const [name, type] of entries) {
            if (results.length >= MAX_SEARCH_MATCHES) return;

            const fullUri = vscode.Uri.joinPath(dirUri, name);

            if (type === vscode.FileType.Directory) {
                if (excludedDirs.has(name)) continue;
                await searchDir(fullUri);
            } else if (type === vscode.FileType.File) {
                // Skip binary or large files (heuristic)
                if (name.endsWith('.log') || name.endsWith('.lock')) continue;

                try {
                    const uint8Array = await vscode.workspace.fs.readFile(fullUri);
                    const content = textDecoder.decode(uint8Array);
                    if (content.includes(query)) {
                        results.push(fullUri.fsPath);
                    }
                } catch (error) {
                    // Ignore binary files or read errors
                }
            }
        }
    }

    await searchDir(startUri);

    if (results.length === 0) return "No matches found.";

    const output = results.join('\n');
    return results.length >= MAX_SEARCH_MATCHES
        ? `${output}\n\n(Limit reached: showing first ${MAX_SEARCH_MATCHES} matches)`
        : output;
}

export async function replaceInFile(filePath: string, search: string, replace: string): Promise<string> {
    const uri = resolvePath(filePath);
    try {
        const doc = await vscode.workspace.openTextDocument(uri);
        const text = doc.getText();

        const index = text.indexOf(search);
        if (index === -1) {
            throw new Error(`Search term "${search}" not found in file ${filePath}`);
        }

        // Calculate start and end positions
        const startPos = doc.positionAt(index);
        const endPos = doc.positionAt(index + search.length); // Original length
        // Note: The range of the *replacement* will be different if lengths differ. 

        const edit = new vscode.WorkspaceEdit();
        const replaceRange = new vscode.Range(startPos, endPos);
        edit.replace(uri, replaceRange, replace);

        const success = await vscode.workspace.applyEdit(edit);
        if (!success) {
            throw new Error(`VS Code failed to apply WorkspaceEdit (replace) for ${filePath}`);
        }

        await doc.save();
        const editor = await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.Active });

        // Calculate the new range for the replacement text
        const newEndPos = doc.positionAt(index + replace.length);
        const newRange = new vscode.Range(startPos, newEndPos);

        editor.revealRange(newRange, vscode.TextEditorRevealType.InCenter);
        DecorationService.decorateModification(editor, newRange);

        return `Successfully replaced "${search}" with "${replace}" in ${filePath}`;
    } catch (error) {
        throw new Error(`Failed to replace in file ${filePath}: ${error}`);
    }
}

export async function listFiles(dirPath: string): Promise<string[]> {
    const uri = resolvePath(dirPath);
    try {
        const entries = await vscode.workspace.fs.readDirectory(uri);
        return entries.map(([name, _type]) => name);
    } catch (error) {
        throw new Error(`Failed to list files in ${dirPath}: ${error}`);
    }
}
