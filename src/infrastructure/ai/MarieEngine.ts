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
        saveHistory: () => Promise<void>
    ): Promise<string> {
        const dispatcher = new MarieEventDispatcher(tracker);
        const session = new MarieSession(this.provider, saveHistory);
        const processor = new MarieToolProcessor(this.toolRegistry, tracker, this.approvalRequester);

        let finalContent = "";
        let toolUse: any = null;

        try {
            // Reactive Event Flow
            for await (const event of session.executeLoop(messages)) {
                dispatcher.dispatch(event);
                if (event.type === 'stage_change' && event.stage === 'done') {
                    // Final response reached (implicit in provider result but trackable here)
                }
            }

            // The session.executeLoop now handles history saving internally after the stream ends.
            // We need to retrieve the final message to check for tool calls.
            const lastMessage = messages[messages.length - 1];
            const content = lastMessage.content;

            if (Array.isArray(content)) {
                const toolCall = content.find(c => c.type === 'tool_use');
                if (toolCall) {
                    const toolResult = await processor.process(toolCall);
                    messages.push({
                        role: "user",
                        content: [{ type: "tool_result", tool_use_id: toolCall.id, content: toolResult }]
                    });
                    await saveHistory();
                    return await this.chatLoop(messages, tracker, saveHistory);
                }
            }

            finalContent = typeof content === 'string' ? content : (content[0]?.text || "");
        } finally {
            // Cleanup and finish
            tracker.setObjectiveStatus('execute_plan', 'completed');
            tracker.setObjectiveStatus('deliver_result', 'completed');
            MarieGhostService.clearAll();
            dispatcher.clear();
            tracker.emitProgressUpdate('Final response delivered.');
        }

        return finalContent;
    }
}
