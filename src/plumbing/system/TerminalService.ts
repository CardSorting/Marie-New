import * as vscode from "vscode"
import { exec } from "child_process"
import * as path from "path"

export async function executeCommand(command: string): Promise<string> {
    return new Promise((resolve) => {
        const workspaceFolders = vscode.workspace.workspaceFolders
        const cwd = workspaceFolders ? workspaceFolders[0].uri.fsPath : undefined

        exec(command, { cwd, maxBuffer: 1024 * 1024 * 5 /* 5MB */ }, (error, stdout, stderr) => {
            let output = ""
            if (stdout) output += `STDOUT:\n${stdout}\n`
            if (stderr) output += `STDERR:\n${stderr}\n`
            if (error) output += `ERROR:\n${error.message}\n`

            if (!output.trim()) output = "Command executed with no output."

            resolve(output.trim())
        })
    })
}
