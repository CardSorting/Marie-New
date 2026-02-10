import * as vscode from "vscode";
import { ProgressUpdate } from "../../domain/marie/MarieTypes";
import { AIStreamEvent } from "./AIProvider";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { MarieGhostService } from "../../services/MarieGhostService.js";

/**
 * Routes raw AI events to the appropriate domain and UI handlers.
 */
export class MarieEventDispatcher {
    private toolNames = new Map<string, string>();
    constructor(private tracker: MarieProgressTracker) { }

    public dispatch(event: AIStreamEvent) {
        const run = this.tracker.getRun();

        switch (event.type) {
            case 'stage_change':
                this.updateStage(event);
                break;

            case 'content_delta':
                this.tracker.emitStream(event.text);
                this.tracker.emitEvent({
                    type: 'content_delta',
                    runId: run.runId,
                    text: event.text,
                    elapsedMs: this.tracker.elapsedMs(),
                });
                break;

            case 'tool_call_delta':
                if (event.argumentsDelta) {
                    const id = event.id || 'default';
                    if (event.name) {
                        // Only set name on first event for this ID to avoid garbled concatenation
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

                    const pathMatch = event.argumentsDelta.match(/"path"\s*:\s*"([^"]*)"/);
                    if (pathMatch) {
                        run.activeFilePath = pathMatch[1];
                        this.tracker.emitProgressUpdate();
                    }
                }
                break;

            case 'usage':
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

    public clear() {
        this.toolNames.clear();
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
