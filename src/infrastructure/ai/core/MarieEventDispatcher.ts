import * as vscode from "vscode";
import { ProgressUpdate } from "../../../domain/marie/MarieTypes";
import { AIStreamEvent } from "../providers/AIProvider";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { MarieGhostService } from "../../../services/MarieGhostService";

/**
 * Routes raw AI events to the appropriate domain and UI handlers.
 */
export class MarieEventDispatcher {
    private toolNames = new Map<string, string>();
    private pendingContent: string = '';
    private throttleTimer: NodeJS.Timeout | null = null;
    private readonly THROTTLE_MS = 50;

    constructor(private tracker: MarieProgressTracker) { }

    public dispatch(event: AIStreamEvent) {
        const run = this.tracker.getRun();

        switch (event.type) {
            case 'stage_change':
                this.flushContent(); // Flush any pending content before stage change
                this.updateStage(event);
                break;

            case 'content_delta':
                this.handleContentDelta(event, run);
                break;

            case 'tool_call_delta':
                this.activeToolDelta(event, run);
                break;

            case 'usage':
                this.flushContent();
                run.usage = event.usage;
                this.tracker.emitEvent({
                    type: 'usage',
                    runId: run.runId,
                    usage: event.usage,
                    elapsedMs: this.tracker.elapsedMs(),
                });
                break;
        }
    }

    private handleContentDelta(event: any, run: any) {
        this.pendingContent += event.text;

        if (!this.throttleTimer) {
            this.throttleTimer = setTimeout(() => {
                this.flushContent();
            }, this.THROTTLE_MS);
        }
    }

    private flushContent() {
        if (!this.pendingContent) return;

        const text = this.pendingContent;
        this.pendingContent = '';
        this.throttleTimer = null;

        const run = this.tracker.getRun(); // Re-fetch run to be safe
        this.tracker.emitStream(text);
        this.tracker.emitEvent({
            type: 'content_delta',
            runId: run.runId,
            text: text,
            elapsedMs: this.tracker.elapsedMs(),
        });
    }

    private activeToolDelta(event: any, run: any) {
        this.flushContent(); // Flush content before tool activity

        if (event.argumentsDelta) {
            const id = event.id || 'default';
            if (event.name) {
                if (!this.toolNames.has(id)) {
                    this.toolNames.set(id, event.name);
                }
            }
            const name = this.toolNames.get(id) || '';

            this.tracker.emitEvent({
                type: 'tool_delta',
                runId: run.runId,
                name: name,
                inputDelta: event.argumentsDelta,
                elapsedMs: this.tracker.elapsedMs(),
            });

            MarieGhostService.handleDelta(id, name, event.argumentsDelta);

            // Optimization: Only run regex if keywords are present
            if (event.argumentsDelta.includes('path') || event.argumentsDelta.includes('file')) {
                const pathMatch = event.argumentsDelta.match(/"path"\s*:\s*"([^"]*)"/);
                if (pathMatch) {
                    run.activeFilePath = pathMatch[1];
                    this.tracker.emitProgressUpdate();
                }
            }
        }
    }

    public clear() {
        this.toolNames.clear();
        this.flushContent();
    }

    private updateStage(event: any) {
        const run = this.tracker.getRun();
        const stage = event.stage;
        run.steps += 1;

        if (['responding', 'calling_tool', 'editing'].includes(stage)) {
            this.tracker.setObjectiveStatus('understand_request', 'completed');
            this.tracker.setObjectiveStatus('execute_plan', 'in_progress', event.label || 'Executing...');
            run.activeObjectiveId = 'execute_plan';
        }

        this.tracker.emitEvent({
            type: 'stage',
            runId: run.runId,
            stage,
            label: event.label || stage,
            elapsedMs: this.tracker.elapsedMs(),
        });
        this.tracker.emitProgressUpdate(event.label || `Stage: ${stage}`);
    }
}
