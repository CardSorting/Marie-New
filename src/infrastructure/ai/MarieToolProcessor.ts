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
        private tracker: MarieProgressTracker
    ) { }

    public async process(toolUse: any): Promise<string> {
        const toolName = toolUse.name;
        const toolInput = toolUse.input;
        const run = this.tracker.getRun();

        run.tools += 1;
        this.tracker.emitEvent({
            type: 'tool',
            runId: run.runId,
            phase: 'start',
            name: toolName,
            input: toolInput,
            elapsedMs: this.tracker.elapsedMs(),
        });

        // 1. Validation
        const validationError = this.validate(toolName, toolInput);
        if (validationError) {
            this.recordError(toolName, validationError);
            return validationError;
        }

        // 2. Approval
        const toolDef = this.toolRegistry.getTool(toolName);
        if (toolDef?.isDestructive) {
            const approved = await this.requestApproval(toolName);
            if (!approved) {
                MarieGhostService.clear(toolUse.id);
                return "Denied by user.";
            }
        }

        // 3. Execution
        try {
            const result = await this.toolRegistry.execute(toolName, toolInput, (update) => {
                this.applyUpdate(update);
            });

            MarieGhostService.clear(toolUse.id);
            this.tracker.emitEvent({
                type: 'tool',
                runId: run.runId,
                phase: 'complete',
                name: toolName,
                message: result,
                elapsedMs: this.tracker.elapsedMs(),
            });
            return result;
        } catch (error) {
            MarieGhostService.clear(toolUse.id);
            const msg = `Error: ${getErrorMessage(error)}`;
            this.recordError(toolName, msg);
            return msg;
        }
    }

    private validate(name: string, input: any): string | null {
        const run = this.tracker.getRun();
        const toolDef = this.toolRegistry.getTool(name);

        if (toolDef?.isDestructive && !run.ritualComplete) {
            return "RITUAL VIOLATION: You must call 'perform_strategic_planning' first. 🧘‍♂️";
        }

        if (name === 'write_file' || name === 'replace_in_file') {
            const path = getStringArg(input, 'path');
            const violations = RitualService.validateDependencies('joyful', [path]);
            if (violations.length > 0) return `DEPENDENCY VIOLATION: ${violations[0].message}`;
        }

        return null;
    }

    private async requestApproval(name: string): Promise<boolean> {
        const run = this.tracker.getRun();
        run.waitingForApproval = true;
        this.tracker.emitProgressUpdate(`Awaiting approval for ${name}`);

        const selection = await vscode.window.showInformationMessage(
            `Marie wants to use ${name}. Allow?`,
            { modal: true },
            'Approve'
        );

        run.waitingForApproval = false;
        return selection === 'Approve';
    }

    private applyUpdate(update: any) {
        const run = this.tracker.getRun();
        if (update.context) run.currentContext = update.context;
        if (update.activeObjectiveId) run.activeObjectiveId = update.activeObjectiveId;
        if (update.lifecycleStage) run.lifecycleStage = update.lifecycleStage;
        if (update.ritualComplete) run.ritualComplete = update.ritualComplete;
        this.tracker.emitProgressUpdate();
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
