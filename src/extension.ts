import * as vscode from "vscode"
import * as path from 'path';
import { Marie } from "./Marie"
import { SidebarProvider } from "./providers/SidebarProvider"
import { JoyService } from "./services/JoyService"
import { JoyLogService } from './services/JoyLogService'
import { MarieGhostService } from './services/MarieGhostService'
import { MarieSCMProvider } from './services/MarieSCMProvider'
import { TerminalService } from './plumbing/terminal/TerminalService';

export function activate(context: vscode.ExtensionContext) {
    console.log('Marie is waking up... ✨');

    const joyLogService = new JoyLogService(context);
    const joyService = new JoyService(context, joyLogService);
    const marie = new Marie(context, joyService)
    const sidebarProvider = new SidebarProvider(context.extensionUri, marie, context)

    // Init stability-critical services
    MarieGhostService.init(context);

    // Register Native SCM-based QuickDiff (Gutter Markers)
    const scmProvider = new MarieSCMProvider(context);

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
    statusBarItem.command = 'mariecoder.focusMarie';
    statusBarItem.text = "$(sparkle) Marie";
    statusBarItem.tooltip = "Click to focus Marie chat";
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);

    // Give SidebarProvider access to status bar to reflect AI state
    sidebarProvider.setStatusBar(statusBarItem);

    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            "mariecoder.SidebarProvider",
            sidebarProvider
        )
    )

    context.subscriptions.push(
        vscode.commands.registerCommand("mariecoder.helloWorld", () => {
            vscode.window.showInformationMessage("Hello World from MarieCoder!")
        })
    )

    context.subscriptions.push(
        vscode.commands.registerCommand("mariecoder.clearChat", () => {
            sidebarProvider.clearChat();
        })
    )

    context.subscriptions.push(
        vscode.commands.registerCommand("mariecoder.focusMarie", () => {
            vscode.commands.executeCommand('mariecoder.SidebarProvider.focus');
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand("mariecoder.approveEdits", () => {
            vscode.window.showInformationMessage("Marie: Edits can be approved in the sidebar. ✨");
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand("mariecoder.discardEdits", () => {
            MarieGhostService.clearAll();
            vscode.window.showInformationMessage("Marie: Previews cleared. 🧘‍♂️");
        })
    );
}

export function deactivate() { }
