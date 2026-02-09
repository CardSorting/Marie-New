import { AIProvider } from "./AIProvider";
import { ToolRegistry } from "../tools/ToolRegistry";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { MarieSession } from "./MarieSession";
import { MarieEventDispatcher } from "./MarieEventDispatcher";
import { MarieToolProcessor } from "./MarieToolProcessor";
import { MarieGhostService } from "../../services/MarieGhostService";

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
        signal?: AbortSignal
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

                    for (const toolCall of toolCalls) {
                        const toolResult = await processor.process(toolCall);

                        // Check for HALT signal
                        if (typeof toolResult === 'string' && toolResult.startsWith('HALT:')) {
                            tracker.emitProgressUpdate('Agent halted due to critical failure.');
                            return toolResult;
                        }

                        toolResultBlocks.push({
                            type: "tool_result",
                            tool_use_id: toolCall.id,
                            content: toolResult
                        });
                    }

                    messages.push({
                        role: "user",
                        content: toolResultBlocks
                    });
                    await saveHistory(tracker.getRun());
                    return await this.chatLoop(messages, tracker, saveHistory, signal);
                }
            }

            finalContent = typeof content === 'string' ? content : (content[0]?.text || "");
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
