import * as vscode from "vscode";
import { ConfigService } from "../../infrastructure/config/ConfigService";
import { resolvePath } from "./PathResolver";
import { DecorationService } from "../ui/DecorationService";

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

export async function readFile(filePath: string, startLine?: number, endLine?: number, signal?: AbortSignal): Promise<string> {
    if (signal?.aborted) throw new Error(`AbortError: Read of ${filePath} aborted.`);
    const uri = resolvePath(filePath);
    try {
        const uint8Array = await vscode.workspace.fs.readFile(uri);
        if (signal?.aborted) throw new Error(`AbortError: Read of ${filePath} aborted.`);
        const text = textDecoder.decode(uint8Array);

        if (startLine !== undefined || endLine !== undefined) {
            const lines = text.split('\n');
            const start = startLine !== undefined ? Math.max(0, startLine - 1) : 0;
            const end = endLine !== undefined ? Math.min(lines.length, endLine) : lines.length;
            return lines.slice(start, end).join('\n');
        }

        return text;
    } catch (error) {
        throw new Error(`Failed to read file ${filePath}: ${error}`);
    }
}

export async function writeFile(filePath: string, content: string, signal?: AbortSignal, expectedMtime?: number): Promise<void> {
    if (signal?.aborted) throw new Error(`AbortError: Write to ${filePath} aborted.`);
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

        if (signal?.aborted) throw new Error(`AbortError: Write to ${filePath} aborted.`);

        // INTIMATE STABILITY: Check for external modifications
        try {
            const currentStat = await vscode.workspace.fs.stat(uri);
            if (expectedMtime && currentStat.mtime > expectedMtime + 1000) { // 1s tolerance
                console.warn(`[FileService] EXTERNAL MODIFICATION DETECTED for ${filePath}. File mtime: ${currentStat.mtime}, Expected: ${expectedMtime}`);
                // For now, we log and proceed, but in a "Deep Stability" run we might want to throw or prompt.
            }
        } catch (e) {
            // File doesn't exist yet, which is fine
        }

        // Write directly to the filesystem using vscode.workspace.fs
        console.log(`[FileService] Writing ${content.length} bytes to ${uri.fsPath}`);
        await vscode.workspace.fs.writeFile(uri, textEncoder.encode(content));
        console.log(`[FileService] Write completed successfully`);

        // Verify the file was written
        const stat = await vscode.workspace.fs.stat(uri);
        console.log(`[FileService] File stat after write: size=${stat.size}, type=${stat.type}, mtime=${stat.mtime}`);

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
export async function searchFiles(query: string, searchPath: string, signal?: AbortSignal): Promise<string> {
    const startUri = resolvePath(searchPath);
    const results: { path: string, matches: { line: number, content: string }[] }[] = [];

    const excludedDirs = new Set(ConfigService.getExcludedFiles());

    async function searchDir(dirUri: vscode.Uri) {
        if (signal?.aborted) return;
        if (results.length >= MAX_SEARCH_MATCHES) return;

        let entries: [string, vscode.FileType][];
        try {
            entries = await vscode.workspace.fs.readDirectory(dirUri);
        } catch (error) {
            return;
        }

        for (const [name, type] of entries) {
            if (signal?.aborted) return;
            if (results.length >= MAX_SEARCH_MATCHES) return;

            const fullUri = vscode.Uri.joinPath(dirUri, name);

            if (type === vscode.FileType.Directory) {
                if (excludedDirs.has(name)) continue;
                await searchDir(fullUri);
            } else if (type === vscode.FileType.File) {
                if (name.endsWith('.log') || name.endsWith('.lock')) continue;

                try {
                    const uint8Array = await vscode.workspace.fs.readFile(fullUri);
                    const content = textDecoder.decode(uint8Array);

                    if (content.includes(query)) {
                        const fileMatches: { line: number, content: string }[] = [];
                        const lines = content.split('\n');
                        lines.forEach((lineText, idx) => {
                            if (lineText.includes(query)) {
                                fileMatches.push({ line: idx + 1, content: lineText.trim() });
                            }
                        });

                        if (fileMatches.length > 0) {
                            results.push({ path: fullUri.fsPath, matches: fileMatches });
                        }
                    }
                } catch (error) {
                    // Ignore binary files or read errors
                }
            }
        }
    }

    await searchDir(startUri);
    if (signal?.aborted) return "Search aborted by user.";

    if (results.length === 0) return "No matches found.";

    let output = "";
    results.forEach(res => {
        output += `\n📄 ${res.path}\n`;
        res.matches.forEach(m => {
            output += `  L${m.line}: ${m.content}\n`;
        });
    });

    return results.length >= MAX_SEARCH_MATCHES
        ? `${output}\n\n(Limit reached: showing first ${MAX_SEARCH_MATCHES} files with matches)`
        : output;
}

export async function replaceInFile(filePath: string, search: string, replace: string): Promise<string> {
    const uri = resolvePath(filePath);
    try {
        const doc = await vscode.workspace.openTextDocument(uri);
        const text = doc.getText();

        const occurrences = text.split(search).length - 1;
        if (occurrences === 0) {
            throw new Error(`Search term not found in file ${filePath}`);
        }
        if (occurrences > 1) {
            throw new Error(`Ambiguous replacement: Search term found ${occurrences} times in ${filePath}. Please provide more context (neighboring lines) to ensure surgical precision.`);
        }

        const index = text.indexOf(search);
        const startPos = doc.positionAt(index);
        const endPos = doc.positionAt(index + search.length);

        const edit = new vscode.WorkspaceEdit();
        const replaceRange = new vscode.Range(startPos, endPos);
        edit.replace(uri, replaceRange, replace);

        const success = await vscode.workspace.applyEdit(edit);
        if (!success) {
            throw new Error(`VS Code failed to apply WorkspaceEdit (replace) for ${filePath}`);
        }

        await doc.save();
        const editor = await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.Active });

        const newEndPos = doc.positionAt(index + replace.length);
        const newRange = new vscode.Range(startPos, newEndPos);

        editor.revealRange(newRange, vscode.TextEditorRevealType.InCenter);
        DecorationService.decorateModification(editor, newRange);

        return `Successfully replaced content in ${filePath}. ✨`;
    } catch (error) {
        throw new Error(`Failed to replace in file ${filePath}: ${error}`);
    }
}

export async function listFiles(dirPath: string, signal?: AbortSignal): Promise<string> {
    if (signal?.aborted) throw new Error(`AbortError: List directory ${dirPath} aborted.`);
    const uri = resolvePath(dirPath);
    try {
        const entries = await vscode.workspace.fs.readDirectory(uri);
        const results = await Promise.all(entries.map(async ([name, type]) => {
            const fullUri = vscode.Uri.joinPath(uri, name);
            let size = 0;
            if (type === vscode.FileType.File) {
                try {
                    const stat = await vscode.workspace.fs.stat(fullUri);
                    size = stat.size;
                } catch { }
            }

            const typeStr = type === vscode.FileType.Directory ? "DIR " : "FILE";
            const sizeStr = type === vscode.FileType.File ? ` (${(size / 1024).toFixed(1)} KB)` : "";
            return `${typeStr} ${name}${sizeStr}`;
        }));

        return results.join('\n') || "Directory is empty.";
    } catch (error) {
        throw new Error(`Failed to list files in ${dirPath}: ${error}`);
    }
}
