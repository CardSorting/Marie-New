import { AIProvider, AIStreamEvent } from "../providers/AIProvider";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { ConfigService } from "../../config/ConfigService";
import { ContextManager } from "../context/ContextManager";
import { SYSTEM_PROMPT } from "../../../prompts";
import { MarieResponse } from "./MarieResponse";

/**
 * Manages a single AI chat session with a reactive streaming model.
 */
export class MarieSession {
    constructor(
        private provider: AIProvider,
        private saveHistory: (telemetry?: any) => Promise<void>,
        private messages: any[],
        private tracker?: MarieProgressTracker
    ) { }

    public async *executeLoop(messages: any[], signal?: AbortSignal, councilSnapshot?: {
        strategy: string; mood: string; flowState: number;
        errorHotspots: Record<string, number>;
        successStreak?: number;
        strategyTimeline?: Array<{ strategy: string, reason: string, ago: string }>;
        recoveryPatterns?: Array<{ failedTool: string, recoveryTool: string, count: number }>;
        sessionScore?: { score: number, grade: string };
        comboPeak?: number;
        moodHistory?: string[];
    }): AsyncGenerator<AIStreamEvent> {
        const managedMessages = await ContextManager.manage(messages, this.provider, councilSnapshot);

        // Critical O(N^2) Fix: Update the source array if pruning occurred.
        // This ensures MarieEngine sees the summarized history, preventing re-summarization loops.
        if (managedMessages !== messages) {
            messages.length = 0;
            // Stack-safe update: Avoid spread operator `...` which fails for >65k items
            for (const msg of managedMessages) {
                messages.push(msg);
            }
        }

        const params = {
            model: ConfigService.getModel(),
            max_tokens: 2048,
            messages: managedMessages,
            system: SYSTEM_PROMPT,
        } as any;

        // Wrap the provider's callback-based stream into an async generator
        const eventQueue: AIStreamEvent[] = [];
        let resolver: ((value: any) => void) | null = null;

        const onAbort = () => {
            if (resolver) {
                resolver({ done: true, value: undefined });
                resolver = null;
            }
        };
        signal?.addEventListener('abort', onAbort);

        let streamPromise: Promise<any>;
        try {
            streamPromise = this.provider.createMessageStream(params, (event) => {
                eventQueue.push(event);
                if (resolver) {
                    resolver({ value: eventQueue.shift(), done: false });
                    resolver = null;
                }
            }, signal);

            while (true) {
                if (signal?.aborted) break;

                if (eventQueue.length > 0) {
                    const event = eventQueue.shift()!;
                    yield event;
                } else {
                    const result: any = await Promise.race([
                        streamPromise.then(() => ({ done: true })),
                        new Promise(r => resolver = r)
                    ]);

                    if (result.done) {
                        while (eventQueue.length > 0) {
                            const event = eventQueue.shift()!;
                            yield event;
                        }
                        break;
                    }

                    yield result.value;
                }
            }
        } finally {
            signal?.removeEventListener('abort', onAbort);
        }

        const response = await streamPromise;

        let finalContent: any = response.content;

        // Robustly merge tool uses into blocks if present
        if (response.tool_uses && response.tool_uses.length > 0) {
            const blocks: any[] = [];

            // Add existing content (handle both string and block array)
            if (Array.isArray(response.content)) {
                blocks.push(...response.content);
            } else if (response.content) {
                blocks.push({ type: 'text', text: response.content });
            }

            // Add tool uses
            for (const tool of response.tool_uses) {
                blocks.push({ type: 'tool_use', ...tool });
            }
            finalContent = blocks;
        }

        messages.push({
            role: "assistant",
            content: finalContent
        });

        // Save history with latest telemetry
        await this.saveHistory(this.tracker?.getRun());
    }

    /**
     * Non-streaming version for simpler engine integration.
     */
    public async generate(): Promise<MarieResponse> {
        const snapshot = this.tracker?.getRun().councilSnapshot;

        const params = {
            model: ConfigService.getModel(),
            max_tokens: 2048,
            messages: await ContextManager.manage(this.messages, this.provider, snapshot),
            system: SYSTEM_PROMPT,
        } as any;

        const response = await this.provider.createMessageStream(params, () => { });

        let finalContent: any = response.content;
        if (response.tool_uses && response.tool_uses.length > 0) {
            const blocks: any[] = [];
            if (Array.isArray(response.content)) blocks.push(...response.content);
            else if (response.content) blocks.push({ type: 'text', text: response.content });
            for (const tool of response.tool_uses) blocks.push({ type: 'tool_use', ...tool });
            finalContent = blocks;
        }

        this.messages.push({ role: "assistant", content: finalContent });
        return new MarieResponse(finalContent);
    }
}
