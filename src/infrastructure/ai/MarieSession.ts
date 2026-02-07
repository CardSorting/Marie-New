import { AIProvider, AIStreamEvent } from "./AIProvider";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { ConfigService } from "../config/ConfigService";
import { ContextManager } from "./ContextManager";
import { SYSTEM_PROMPT } from "../../prompts";
import { MarieEventDispatcher } from "./MarieEventDispatcher";

/**
 * Manages a single AI chat session with a reactive streaming model.
 */
export class MarieSession {
    constructor(
        private provider: AIProvider,
        private saveHistory: () => Promise<void>
    ) { }

    public async *executeLoop(messages: any[]): AsyncGenerator<AIStreamEvent> {
        const params = {
            model: ConfigService.getModel(),
            max_tokens: 2048,
            messages: await ContextManager.manage(messages, this.provider),
            system: SYSTEM_PROMPT,
        } as any;

        let toolUse: any = null;
        let content = "";

        // Wrap the provider's callback-based stream into an async generator
        const eventQueue: AIStreamEvent[] = [];
        let resolver: ((value: any) => void) | null = null;

        const streamPromise = this.provider.createMessageStream(params, (event) => {
            eventQueue.push(event);
            if (resolver) {
                resolver({ value: eventQueue.shift(), done: false });
                resolver = null;
            }
        });

        while (true) {
            if (eventQueue.length > 0) {
                const event = eventQueue.shift()!;
                if (event.type === 'content_delta') content += event.text;
                yield event;
            } else {
                const result: any = await Promise.race([
                    streamPromise.then(() => ({ done: true })),
                    new Promise(r => resolver = r)
                ]);
                if (result.done) break;
                if (result.value.type === 'content_delta') content += result.value.text;
                yield result.value;
            }
        }

        const response = await streamPromise;
        messages.push({
            role: "assistant",
            content: response.tool_use ? [{ type: "tool_use", ...response.tool_use }] : response.content
        });
        await this.saveHistory();
    }
}
