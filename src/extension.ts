import * as vscode from "vscode"
import { Marie } from "./Marie"
import { SidebarProvider } from "./providers/SidebarProvider"
import { JoyService } from "./services/JoyService"
import { JoyLogService } from './services/JoyLogService'

export function activate(context: vscode.ExtensionContext) {
    console.log('Marie is waking up... ✨');

    const joyLogService = new JoyLogService(context);
    const joyService = new JoyService(context, joyLogService);
    const marie = new Marie(joyService)
    const sidebarProvider = new SidebarProvider(context.extensionUri, marie)

    // Connect JoyService to SidebarProvider
    joyService.setOnJoyScoreChange((score, status, tips) => {
        sidebarProvider.postMessage({ type: 'onJoyScore', value: { score, status, tips } });
    });

    // Marie Status Bar Companion
    const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    statusBarItem.command = 'marie-new.focusMarie';
    statusBarItem.text = "$(sparkle) Marie";
    statusBarItem.tooltip = "Click to focus Marie chat";
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);

    // Give SidebarProvider access to status bar to reflect AI state
    sidebarProvider.setStatusBar(statusBarItem);

    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            "marie-new.SidebarProvider",
            sidebarProvider
        )
    )

    context.subscriptions.push(
        vscode.commands.registerCommand("marie-new.helloWorld", () => {
            vscode.window.showInformationMessage("Hello World from Marie-New!")
        })
    )

    context.subscriptions.push(
        vscode.commands.registerCommand("marie-new.clearChat", () => {
            sidebarProvider.clearChat();
        })
    )

    context.subscriptions.push(
        vscode.commands.registerCommand("marie-new.focusMarie", () => {
            vscode.commands.executeCommand('marie-new.SidebarProvider.focus');
        })
    )
}

export function deactivate() { }
