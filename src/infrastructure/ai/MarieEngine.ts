import { AIProvider, AIStreamEvent } from "./AIProvider";
import { ToolRegistry } from "../tools/ToolRegistry";
import { ContextManager } from "./ContextManager";
import { ConfigService } from "../config/ConfigService";
import { SYSTEM_PROMPT } from "../../prompts";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { MarieCallbacks, RunTelemetry, MarieRunStage } from "../../domain/marie/MarieTypes";
import { getErrorMessage } from "../../plumbing/utils/ErrorUtils";
import { InteractionService } from "../../services/InteractionService";
import { getStringArg } from "../tools/ToolUtils";
import { RitualService } from "../../domain/joy/RitualService";
import { ProgressUpdate } from "../../domain/marie/MarieTypes";

export class MarieEngine {
    constructor(
        private provider: AIProvider,
        private toolRegistry: ToolRegistry
    ) { }

    public async chatLoop(
        messages: any[],
        tracker: MarieProgressTracker,
        saveHistory: () => Promise<void>
    ): Promise<string> {
        const run = tracker.getRun();
        const managedMessages = await ContextManager.manage(messages, this.provider);

        const params = {
            model: ConfigService.getModel(),
            max_tokens: 1024,
            messages: managedMessages,
            system: SYSTEM_PROMPT,
            tools: this.toolRegistry.getTools(),
        };

        const handleAIEvent = (event: AIStreamEvent) => {
            if (event.type === 'stage_change') {
                const mappedStage = this.mapProviderStage(event.stage);
                run.steps += 1;

                if (mappedStage === 'responding' || mappedStage === 'calling_tool' || mappedStage === 'editing') {
                    tracker.setObjectiveStatus('understand_request', 'completed', 'Request context understood.');
                    tracker.setObjectiveStatus('execute_plan', 'in_progress', event.label || 'Executing plan.');
                    run.activeObjectiveId = 'execute_plan';
                }

                tracker.emitEvent({
                    type: 'stage',
                    runId: run.runId,
                    stage: mappedStage,
                    label: event.label || mappedStage,
                    elapsedMs: tracker.elapsedMs(),
                });
                tracker.emitProgressUpdate(event.label || `Stage: ${mappedStage}`);
            }

            if (event.type === 'content_delta') {
                tracker.emitEvent({
                    type: 'content_delta',
                    runId: run.runId,
                    text: event.text,
                    elapsedMs: tracker.elapsedMs(),
                });
                return;
            }

            if (event.type === 'usage') {
                run.usage = event.usage;
                tracker.emitEvent({
                    type: 'usage',
                    runId: run.runId,
                    usage: event.usage,
                    elapsedMs: tracker.elapsedMs(),
                });
            }
        };

        const response = await this.provider.createMessageStream(params, handleAIEvent);

        messages.push({
            role: "assistant",
            content: response.tool_use ? [{ type: "tool_use", ...response.tool_use }] : response.content
        });
        await saveHistory();

        if (response.tool_use) {
            const toolName = response.tool_use.name;
            const toolInput = response.tool_use.input;
            let toolResult = "";

            const toolDef = this.toolRegistry.getTool(toolName);
            let allowed = true;

            run.tools += 1;
            tracker.emitEvent({
                type: 'tool',
                runId: run.runId,
                phase: 'start',
                name: toolName,
                input: toolInput,
                elapsedMs: tracker.elapsedMs(),
            });
            tracker.emitProgressUpdate(`Executing tool: ${toolName}`);

            if (toolDef?.isDestructive) {
                // RITUAL GATING: Mandatory planning ritual for destructive tools
                if (!run.ritualComplete) {
                    toolResult = "RITUAL VIOLATION: You must call 'perform_strategic_planning' before executing destructive tools. Respect the garden. 🧘‍♂️";
                    tracker.emitEvent({
                        type: 'tool',
                        runId: run.runId,
                        phase: 'error',
                        name: toolName,
                        message: toolResult,
                        elapsedMs: tracker.elapsedMs()
                    });
                    tracker.emitProgressUpdate("Ritual required.");
                    messages.push({
                        role: "user",
                        content: [{ type: "tool_result", tool_use_id: response.tool_use.id, content: toolResult }]
                    });
                    await saveHistory();
                    return await this.chatLoop(messages, tracker, saveHistory);
                }

                // DEPENDENCY GUARD: Check for Conceptual Backflow
                if (toolName === 'write_file' || toolName === 'replace_in_file') {
                    const targetPath = getStringArg(toolInput, 'path');
                    // We assume the ritual JoyZone is the current source zone
                    const sourceZone: any = run.achieved.find(a => a.includes('zone protocols'))?.split(' ')[2] || 'joyful';
                    const violations = RitualService.validateDependencies(sourceZone, [targetPath]);

                    if (violations.length > 0) {
                        toolResult = `DEPENDENCY VIOLATION: ${violations[0].message}`;
                        tracker.emitEvent({
                            type: 'tool',
                            runId: run.runId,
                            phase: 'error',
                            name: toolName,
                            message: toolResult,
                            elapsedMs: tracker.elapsedMs()
                        });
                        tracker.emitProgressUpdate("Boundary violation.");
                        messages.push({
                            role: "user",
                            content: [{ type: "tool_result", tool_use_id: response.tool_use.id, content: toolResult }]
                        });
                        await saveHistory();
                        return await this.chatLoop(messages, tracker, saveHistory);
                    }
                }

                run.waitingForApproval = true;
                tracker.emitEvent({
                    type: 'checkpoint',
                    runId: run.runId,
                    status: 'awaiting_approval',
                    toolName,
                    summary: { what: `Execute ${toolName}`, why: 'Destructive', impact: 'Paused' },
                    elapsedMs: tracker.elapsedMs(),
                });
                allowed = await InteractionService.requestPermission(toolName, toolInput);
            }

            if (!allowed) {
                toolResult = "Denied.";
                run.waitingForApproval = false;
                tracker.emitEvent({ type: 'tool', runId: run.runId, phase: 'denied', name: toolName, elapsedMs: tracker.elapsedMs() });
            } else {
                try {
                    toolResult = await this.toolRegistry.execute(toolName, toolInput, (update) => {
                        if (update.context) run.currentContext = update.context;
                        if (update.completedObjectiveIds) {
                            update.completedObjectiveIds.forEach((id: string) => tracker.setObjectiveStatus(id, 'completed'));
                        }
                        if (update.activeObjectiveId) run.activeObjectiveId = update.activeObjectiveId;
                        if (update.achieved) {
                            update.achieved.forEach((a: string) => tracker.recordAchievement(a));
                        }
                        if (update.lifecycleStage) run.lifecycleStage = update.lifecycleStage;
                        if (update.ritualComplete) run.ritualComplete = update.ritualComplete;
                        tracker.emitProgressUpdate();
                    });
                    tracker.emitEvent({
                        type: 'tool',
                        runId: run.runId,
                        phase: 'complete',
                        name: toolName,
                        message: toolResult,
                        elapsedMs: tracker.elapsedMs(),
                    });
                    tracker.recordAchievement(`Completed tool: ${toolName}`);
                } catch (error) {
                    toolResult = `Error: ${getErrorMessage(error)}`;
                    tracker.emitEvent({ type: 'tool', runId: run.runId, phase: 'error', name: toolName, message: toolResult, elapsedMs: tracker.elapsedMs() });
                }
            }

            messages.push({
                role: "user",
                content: [{ type: "tool_result", tool_use_id: response.tool_use.id, content: toolResult }]
            });
            await saveHistory();

            return await this.chatLoop(messages, tracker, saveHistory);
        }

        tracker.setObjectiveStatus('execute_plan', 'completed');
        tracker.setObjectiveStatus('deliver_result', 'completed');
        tracker.emitProgressUpdate('Final response delivered.');
        tracker.emitEvent({ type: 'run_completed', runId: run.runId, elapsedMs: tracker.elapsedMs(), steps: run.steps, tools: run.tools });

        return response.content;
    }

    private mapProviderStage(stage: string): MarieRunStage {
        const stages: MarieRunStage[] = ['thinking', 'planning', 'responding', 'calling_tool', 'editing', 'finalizing', 'done', 'error'];
        return (stages.includes(stage as any) ? stage : 'thinking') as MarieRunStage;
    }
}
