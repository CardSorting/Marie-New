import { AIProvider } from "./AIProvider";
import { ToolRegistry } from "../tools/ToolRegistry";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { MarieSession } from "./MarieSession";
import { MarieEventDispatcher } from "./MarieEventDispatcher";
import { MarieToolProcessor } from "./MarieToolProcessor";
import { MarieGhostService } from "../../services/MarieGhostService";
import { VALIDATOR_SYSTEM_PROMPT } from "../../prompts";
import { ConfigService } from "../config/ConfigService";
import { MarieAuditor } from "./MarieAuditor";
import { MarieScribe } from "./MarieScribe";

/**
 * Entry point for the AI Engine. Thin orchestrator of modular units.
 */
export class MarieEngine {
    constructor(
        private provider: AIProvider,
        private toolRegistry: ToolRegistry,
        private approvalRequester: (name: string, input: any) => Promise<boolean>
    ) { }

    public async chatLoop(
        messages: any[],
        tracker: MarieProgressTracker,
        saveHistory: (telemetry?: any) => Promise<void>,
        signal?: AbortSignal,
        consecutiveErrorCount: number = 0
    ): Promise<string> {
        const dispatcher = new MarieEventDispatcher(tracker);
        const session = new MarieSession(this.provider, saveHistory, tracker);
        const processor = new MarieToolProcessor(this.toolRegistry, tracker, this.approvalRequester);

        let finalContent = "";

        try {
            // Reactive Event Flow
            for await (const event of session.executeLoop(messages, signal)) {
                dispatcher.dispatch(event);
            }

            // The session.executeLoop now handles history saving internally after the stream ends.
            // We need to retrieve the final message to check for tool calls.
            const lastMessage = messages[messages.length - 1];
            const content = lastMessage.content;

            if (Array.isArray(content)) {
                const toolCalls = content.filter(c => c.type === 'tool_use');
                if (toolCalls.length > 0) {
                    const toolResultBlocks: any[] = [];
                    let turnFailureCount = 0;

                    for (const toolCall of toolCalls) {
                        const toolResult = await processor.process(toolCall);

                        // Check for HALT signal
                        if (typeof toolResult === 'string' && toolResult.startsWith('HALT:')) {
                            tracker.emitProgressUpdate('Agent halted due to critical failure.');
                            return toolResult;
                        }

                        // Check for Error signal
                        if (typeof toolResult === 'string' && toolResult.startsWith('Error')) {
                            turnFailureCount++;
                        }

                        toolResultBlocks.push({
                            type: "tool_result",
                            tool_use_id: toolCall.id,
                            content: toolResult
                        });
                    }

                    // Strategic Stall Detection
                    // If ALL tools in this turn failed, increment the error count.
                    // If valid work was done, reset the count.
                    const nextErrorCount = (turnFailureCount === toolCalls.length)
                        ? consecutiveErrorCount + 1
                        : 0;

                    messages.push({
                        role: "user",
                        content: toolResultBlocks
                    });

                    // Intervention Protocol
                    if (nextErrorCount >= 3) {
                        messages.push({
                            role: "user",
                            content: "⚠️ SYSTEM INTERVENTION: You have failed 3 consecutive turns. Please STOP, analyze the error history, and list 3 alternative approaches before proceeding. Do NOT retry the same failed action."
                        });
                        // Reset count after intervention to allow recovery
                        return await this.chatLoop(messages, tracker, saveHistory, signal, 0);
                    }

                    await saveHistory(tracker.getRun());
                    return await this.chatLoop(messages, tracker, saveHistory, signal, nextErrorCount);
                }
            }

            finalContent = typeof content === 'string' ? content : (content[0]?.text || "");

            // OBJECTIVE GUARDRAIL (Recursive Task Integrity)
            // Before we accept "finalContent" as the end, check if we have unfinished business.
            const pendingObjectives = tracker.getPendingObjectives();
            if (pendingObjectives.length > 0) {
                // If we are here, it means the model returned text (no tool calls) but objectives remain.
                // We must intervene and force a recursion unless we are too deep.

                // Safety: If we are already in an intervention loop (high error count) and still stuck, let it go to avoid infinite loops.
                // But generally, we want to push back.
                if (consecutiveErrorCount < 5) {
                    const pendingList = pendingObjectives.map(o => `- [ ] ${o.label}`).join('\n');
                    const interventionMsg = `⚠️ SYSTEM ALERT: You have submitted a final response, but the following objectives are still INCOMPLETE:\n${pendingList}\n\nPlease proceed with the next step to complete these objectives, or mark them as 'skipped' using 'update_run_objectives' if they are no longer relevant. Do NOT say goodbye until the work is verified complete.`;

                    messages.push({
                        role: "user",
                        content: interventionMsg
                    });

                    // Recurse with incremented error count to prevent infinite nagging
                    return await this.chatLoop(messages, tracker, saveHistory, signal, consecutiveErrorCount + 1);
                }
            }

            // PHASE 7: ACTIVE AUDITOR (Tool-Equipped Validator)
            // If objectives look fine, run a final validation pass with a fresh perspective.
            // Only do this if we haven't already been rejected significantly (to avoid infinite loops)
            // and if the content is substantial.
            if (consecutiveErrorCount < 3 && finalContent.length > 20) {
                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: "Initializing Active Auditor for deep verification...",
                    elapsedMs: tracker.elapsedMs()
                });

                const auditor = new MarieAuditor(this.provider, this.toolRegistry, this.approvalRequester);
                const rejectionReason = await auditor.audit(messages, tracker, saveHistory);

                if (rejectionReason) {
                    tracker.emitEvent({
                        type: 'reasoning',
                        runId: tracker.getRun().runId,
                        text: `Auditor Rejected: ${rejectionReason.substring(0, 50)}...`,
                        elapsedMs: tracker.elapsedMs()
                    });

                    messages.push({
                        role: "user",
                        content: `⚠️ AUDITOR FEEDBACK: Your work was REJECTED during final verification.\n\nReason: ${rejectionReason}\n\nPlease address this feedback immediately and provide the corrected solution.`
                    });
                    // Recurse with error count incremented to prevent infinite loops
                    return await this.chatLoop(messages, tracker, saveHistory, signal, consecutiveErrorCount + 1);
                }

                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: "Auditor Verified. ✨",
                    elapsedMs: tracker.elapsedMs()
                });

                // PHASE 9: THE SCRIBE (Deep Traceability)
                // Generate a final completion report with evidence.
                const scribe = new MarieScribe(this.provider);
                await scribe.generateReport(tracker);
            }

        } finally {
            // Cleanup: clear ephemeral UI states but DON'T mark completed here
            MarieGhostService.clearAll();
            dispatcher.clear();
        }

        // Only mark as completed if we actually reached the end of the chain
        tracker.setObjectiveStatus('execute_plan', 'completed');
        tracker.setObjectiveStatus('deliver_result', 'completed');
        tracker.emitProgressUpdate('Final response delivered.');
        // Clear structural memory on completion
        await saveHistory(null);

        return finalContent;
    }


}
