import * as vscode from "vscode";
import { ToolRegistry } from "../tools/ToolRegistry";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { RitualService } from "../../domain/joy/RitualService";
import { getStringArg } from "../tools/ToolUtils";
import { getErrorMessage } from "../../plumbing/utils/ErrorUtils";
import { MarieGhostService } from "../../services/MarieGhostService.js";

/**
 * Handles the validation and execution of AI tool calls.
 */
export class MarieToolProcessor {
    constructor(
        private toolRegistry: ToolRegistry,
        private tracker: MarieProgressTracker,
        private approvalRequester: (name: string, input: any) => Promise<boolean>
    ) { }

    public async process(toolCall: { id: string, name: string, input: any }): Promise<string> {
        const { name, start_line, end_line } = toolCall as any; // Handle strict type checking if needed
        const input = toolCall.input;
        const tool = this.toolRegistry.getTool(toolCall.name);

        if (!tool) {
            this.recordError(toolCall.name, "Tool not found");
            return `Tool ${toolCall.name} not found`;
        }

        try {
            const validationError = this.validate(toolCall.name, input);
            if (validationError) {
                this.recordError(toolCall.name, validationError);
                return `Error: ${validationError}`;
            }

            if (tool.isDestructive) {
                const approved = await this.requestApproval(toolCall.name, input);
                if (!approved) {
                    this.recordError(toolCall.name, "User denied approval");
                    return "User denied this action.";
                }
            }

            this.tracker.emitEvent({
                type: 'tool',
                runId: this.tracker.getRun().runId,
                phase: 'start',
                name: toolCall.name,
                input,
                elapsedMs: this.tracker.elapsedMs()
            });

            const result = await tool.execute(input);

            this.tracker.emitEvent({
                type: 'tool',
                runId: this.tracker.getRun().runId,
                phase: 'complete',
                name: toolCall.name,
                message: typeof result === 'string' ? result.substring(0, 100) : 'Completed',
                elapsedMs: this.tracker.elapsedMs()
            });

            // Handle structure updates
            if (result && typeof result === 'object') {
                this.applyUpdate(result, toolCall.name);
            }

            return typeof result === 'string' ? result : JSON.stringify(result);

        } catch (error) {
            const msg = getErrorMessage(error);
            this.recordError(toolCall.name, msg);
            return `Error executing ${toolCall.name}: ${msg}`;
        }
    }

    private validate(name: string, input: any): string | null {
        if (!input) return "Input is required";
        return null;
    }

    private async requestApproval(name: string, input: any): Promise<boolean> {
        const run = this.tracker.getRun();
        run.waitingForApproval = true;
        this.tracker.emitProgressUpdate(`Awaiting approval for ${name}`);

        // Use the callback to request approval via the frontend
        const approved = await this.approvalRequester(name, input);

        run.waitingForApproval = false;
        return approved;
    }

    private applyUpdate(update: any, toolName: string) {
        const run = this.tracker.getRun();
        if (update.context) run.currentContext = update.context;
        if (update.activeObjectiveId) run.activeObjectiveId = update.activeObjectiveId;
        if (update.lifecycleStage) run.lifecycleStage = update.lifecycleStage;
        if (update.ritualComplete) run.ritualComplete = update.ritualComplete;
        if (update.currentPass !== undefined) run.currentPass = update.currentPass;
        if (update.totalPasses !== undefined) run.totalPasses = update.totalPasses;
        if (update.passFocus) run.passFocus = update.passFocus;

        // Auto-increment currentPass on checkpoint_pass or if specifically requested
        if (toolName === 'checkpoint_pass' && run.currentPass !== undefined) {
            run.currentPass++;
        }

        if (run.currentPass !== undefined && run.totalPasses !== undefined && run.passFocus) {
            this.tracker.emitPassTransition(run.currentPass, run.totalPasses, run.passFocus);
        } else {
            this.tracker.emitProgressUpdate();
        }
    }

    private recordError(name: string, message: string) {
        this.tracker.emitEvent({
            type: 'tool',
            runId: this.tracker.getRun().runId,
            phase: 'error',
            name,
            message,
            elapsedMs: this.tracker.elapsedMs()
        });
    }
}
