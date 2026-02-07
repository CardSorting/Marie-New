import * as vscode from "vscode"
import * as path from 'path';
import { autoZonePath } from './domain/joy/JoyTools';
import { Marie } from "./Marie"
import { SidebarProvider } from "./providers/SidebarProvider"
import { JoyService } from "./services/JoyService"
import { JoyLogService } from './services/JoyLogService'

export function activate(context: vscode.ExtensionContext) {
    console.log('Marie is waking up... ✨');

    const joyLogService = new JoyLogService(context);
    const joyService = new JoyService(context, joyLogService);
    const marie = new Marie(context, joyService)
    const sidebarProvider = new SidebarProvider(context.extensionUri, marie)

    // Pipe JoyService events to Sidebar
    joyService.onJoyScoreChange(event => {
        sidebarProvider.postMessage({ type: 'onJoyScore', value: event });
    });

    joyService.onLettingGoRequest(event => {
        sidebarProvider.postMessage({
            type: 'requestLettingGo',
            value: { fileName: vscode.workspace.asRelativePath(event.path), lines: event.lines, fullPath: event.path }
        });
    });

    // Pipe JoyLogService achievements to Sidebar
    joyLogService.onAchievementAdded(achievement => {
        sidebarProvider.postMessage({ type: 'onToast', value: achievement.description });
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

export function deactivate() {
    // No explicit teardown is required; disposables are managed via context.subscriptions.
}
