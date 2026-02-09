import * as vscode from 'vscode';
import * as fs from 'fs/promises';
import * as path from 'path';

export class DiscoveryService {
    /**
     * Returns a recursive, tree-like overview of a folder's structure.
     */
    public static async getFolderTree(folderPath: string, maxDepth: number = 3): Promise<string> {
        try {
            const rootName = path.basename(folderPath);
            let result = `# Folder Structure: ${rootName}\n\n`;
            result += await this.generateTree(folderPath, "", 0, maxDepth);
            return result;
        } catch (error) {
            throw new Error(`Failed to generate folder tree for ${folderPath}: ${error}`);
        }
    }

    private static async generateTree(dir: string, indent: string, currentDepth: number, maxDepth: number): Promise<string> {
        if (currentDepth > maxDepth) return "";

        let result = "";
        const entries = await fs.readdir(dir, { withFileTypes: true });

        // Sort: directories first, then files
        const sortedEntries = entries.sort((a, b) => {
            if (a.isDirectory() && !b.isDirectory()) return -1;
            if (!a.isDirectory() && b.isDirectory()) return 1;
            return a.name.localeCompare(b.name);
        });

        for (const entry of sortedEntries) {
            const isLast = sortedEntries.indexOf(entry) === sortedEntries.length - 1;
            const prefix = isLast ? "└── " : "├── ";
            const nextIndent = indent + (isLast ? "    " : "│   ");

            if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'out') {
                continue;
            }

            result += `${indent}${prefix}${entry.name}${entry.isDirectory() ? "/" : ""}\n`;

            if (entry.isDirectory()) {
                result += await this.generateTree(path.join(dir, entry.name), nextIndent, currentDepth + 1, maxDepth);
            }
        }

        return result;
    }
}
