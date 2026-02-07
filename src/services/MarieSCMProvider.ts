import * as vscode from 'vscode';

/**
 * A minimal SCM-based provider to enable native gutter diff markers and scrollbar highlights.
 * This is the "Deep Native" way to show changes without a dedicated diff editor.
 */
export class MarieSCMProvider {
    private static instance: MarieSCMProvider;
    private scm: vscode.SourceControl;
    private diffUris = new Map<string, vscode.Uri>();

    constructor(context: vscode.ExtensionContext) {
        this.scm = vscode.scm.createSourceControl('marie', 'Marie Proposed Edits');

        // Define the QuickDiffProvider implementation
        this.scm.quickDiffProvider = {
            provideOriginalResource: (uri: vscode.Uri) => {
                return this.diffUris.get(uri.toString());
            }
        };

        context.subscriptions.push(this.scm);
        MarieSCMProvider.instance = this;
    }

    public static getInstance(): MarieSCMProvider {
        return this.instance;
    }

    public registerDiff(activeUri: vscode.Uri, originalBaseUri: vscode.Uri) {
        this.diffUris.set(activeUri.toString(), originalBaseUri);
        // We don't need to fire an event; the SCM provider handles it when it detects the prop change
        // but we can force a refresh if needed by updating the scm resource groups (optional)
    }

    public clear(activeUri: vscode.Uri) {
        this.diffUris.delete(activeUri.toString());
    }

    public clearAll() {
        this.diffUris.clear();
    }
}
