import * as vscode from 'vscode';
import { PureStreamParser, PartialToolInput } from '../infrastructure/tools/PureStreamParser.js';
import { MarieSCMProvider } from './MarieSCMProvider.js';

/**
 * Provides inline 'Ghost Text' previews of AI edits and coordinates with SCM for gutter markers.
 */
export class MarieGhostService {
    private static parser = new PureStreamParser();
    private static lastUpdate = 0;

    private static ghostDecoration = vscode.window.createTextEditorDecorationType({
        before: {
            color: new vscode.ThemeColor('editorGhostText.foreground'),
            fontStyle: 'italic',
            margin: '0 0.5em 0 0'
        },
        opacity: '0.4',
        backgroundColor: new vscode.ThemeColor('editorGhostText.background'),
        isWholeLine: true
    });

    public static handleDelta(toolCallId: string, name: string, delta: string) {
        if (!['write_file', 'replace_in_file', 'write_to_file'].includes(name)) return;

        const input = this.parser.append(toolCallId, delta);
        if (input.path && input.content !== undefined) {
            const uri = vscode.Uri.file(input.path);
            const now = Date.now();

            if (now - this.lastUpdate > 40) {
                this.updateGhost(uri, input);
                this.lastUpdate = now;
            }
        }
    }

    private static updateGhost(uri: vscode.Uri, input: PartialToolInput) {
        const editors = vscode.window.visibleTextEditors.filter(e => e.document.uri.toString() === uri.toString());
        editors.forEach(editor => {
            let targetLine = 0;

            if (input.line_start !== undefined) {
                targetLine = Math.max(0, input.line_start - 1);
            } else if (input.old_content) {
                const snapshot = input.old_content.substring(0, 30);
                for (let i = 0; i < editor.document.lineCount; i++) {
                    if (editor.document.lineAt(i).text.includes(snapshot)) {
                        targetLine = i;
                        break;
                    }
                }
            }

            const range = new vscode.Range(targetLine, 0, targetLine, 0);
            const previewText = input.replace || input.content || '';
            const textPreview = ` $(sync~spin) Proposed: ${previewText.substring(0, 80).replace(/\n/g, ' ')}...`;

            editor.setDecorations(this.ghostDecoration, [{
                range,
                renderOptions: {
                    before: {
                        contentText: textPreview
                    }
                }
            }]);

            MarieSCMProvider.getInstance()?.registerDiff(uri, uri);
        });
    }

    public static clear(toolCallId: string) {
        this.parser.clear(toolCallId);
        vscode.window.visibleTextEditors.forEach(e => {
            e.setDecorations(this.ghostDecoration, []);
            MarieSCMProvider.getInstance()?.clear(e.document.uri);
        });
    }

    public static clearAll() {
        this.parser.clearAll();
        vscode.window.visibleTextEditors.forEach(e => {
            e.setDecorations(this.ghostDecoration, []);
            MarieSCMProvider.getInstance()?.clearAll();
        });
    }
}
