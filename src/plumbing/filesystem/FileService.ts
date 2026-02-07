import * as vscode from "vscode"
import * as fs from "fs/promises"
import * as path from "path"

export async function readFile(filePath: string): Promise<string> {
    const absolutePath = resolvePath(filePath)
    return await fs.readFile(absolutePath, "utf-8")
}

export async function writeFile(filePath: string, content: string): Promise<void> {
    const absolutePath = resolvePath(filePath)
    await fs.mkdir(path.dirname(absolutePath), { recursive: true })
    await fs.writeFile(absolutePath, content, "utf-8")
}

export async function deleteFile(filePath: string): Promise<void> {
    const absolutePath = resolvePath(filePath)
    await fs.unlink(absolutePath)
}

import { ConfigService } from "../../infrastructure/config/ConfigService";

const MAX_SEARCH_MATCHES = 50;

export async function searchFiles(query: string, searchPath: string): Promise<string> {
    const absolutePath = resolvePath(searchPath)
    const results: string[] = []

    // Get exclusions dynamically from ConfigService
    const excludedDirs = new Set(ConfigService.getExcludedFiles());

    async function searchDir(dir: string) {
        if (results.length >= MAX_SEARCH_MATCHES) return;

        let entries;
        try {
            entries = await fs.readdir(dir, { withFileTypes: true })
        } catch (error: unknown) {
            return; // Access denied or other error
        }

        for (const entry of entries) {
            if (results.length >= MAX_SEARCH_MATCHES) return;

            const fullPath = path.join(dir, entry.name)

            if (entry.isDirectory()) {
                if (excludedDirs.has(entry.name)) continue;
                await searchDir(fullPath)
            } else {
                // Skip binary or large files (heuristic)
                if (entry.name.endsWith('.log') || entry.name.endsWith('.lock')) continue;

                try {
                    const content = await fs.readFile(fullPath, 'utf-8')
                    if (content.includes(query)) {
                        results.push(fullPath)
                    }
                } catch (error: unknown) {
                    // Ignore binary files or read errors
                }
            }
        }
    }

    await searchDir(absolutePath)

    if (results.length === 0) return "No matches found."

    const output = results.join('\n');
    return results.length >= MAX_SEARCH_MATCHES
        ? `${output}\n\n(Limit reached: showing first ${MAX_SEARCH_MATCHES} matches)`
        : output;
}

export async function replaceInFile(filePath: string, search: string, replace: string): Promise<string> {
    const absolutePath = resolvePath(filePath)
    const content = await fs.readFile(absolutePath, 'utf-8')
    if (!content.includes(search)) {
        throw new Error(`Search term "${search}" not found in file ${filePath}`)
    }
    const newContent = content.split(search).join(replace)
    await fs.writeFile(absolutePath, newContent, 'utf-8')
    return `Successfully replaced ${search} with ${replace} in ${filePath}`
}

export async function listFiles(dirPath: string): Promise<string[]> {
    const absolutePath = resolvePath(dirPath)
    return await fs.readdir(absolutePath)
}

function resolvePath(p: string): string {
    if (path.isAbsolute(p)) return p
    const workspaceFolders = vscode.workspace.workspaceFolders
    if (!workspaceFolders) return p
    return path.join(workspaceFolders[0].uri.fsPath, p)
}
