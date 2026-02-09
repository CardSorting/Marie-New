import Anthropic from "@anthropic-ai/sdk";
import { AIProvider, AIRequestParams, AIResponse, AIStreamEvent } from "./AIProvider";
import { ConfigService } from "../config/ConfigService";
import { JsonUtils } from "../../plumbing/utils/JsonUtils";

export class AnthropicProvider implements AIProvider {
    private client: Anthropic;

    constructor(apiKey: string) {
        this.client = new Anthropic({ apiKey });
    }

    async createMessage(params: AIRequestParams): Promise<AIResponse> {
        const response = await this.client.messages.create({
            model: params.model,
            max_tokens: params.max_tokens || 1024,
            system: params.system,
            messages: params.messages,
            tools: params.tools,
        });

        if (!response.content || response.content.length === 0) {
            throw new Error("Anthropic API returned an empty content array.");
        }

        const content = response.content[0];

        if (content.type === "tool_use") {
            return {
                role: "assistant",
                content: "",
                tool_use: {
                    id: content.id,
                    name: content.name,
                    input: content.input as Record<string, unknown>,
                },
            };
        }

        if (content.type === "text") {
            return {
                role: "assistant",
                content: content.text,
            };
        }

        throw new Error("Unexpected response type from Anthropic");
    }

    async createMessageStream(params: AIRequestParams, onUpdate: (event: AIStreamEvent) => void): Promise<AIResponse> {
        const startTime = Date.now();
        onUpdate({ type: "run_started", timestamp: startTime });
        onUpdate({ type: "stage_change", stage: "thinking", label: "Processing request..." });

        const stream = await this.client.messages.create({
            model: params.model,
            max_tokens: params.max_tokens || 1024,
            system: params.system,
            messages: params.messages,
            tools: params.tools,
            stream: true,
        });

        let fullContent = "";
        let toolUse: { id: string; name: string; input: string } | undefined;
        let hasStartedContent = false;

        for await (const chunk of stream) {
            if (chunk.type === "content_block_delta" && chunk.delta.type === "text_delta") {
                if (!hasStartedContent) {
                    hasStartedContent = true;
                    onUpdate({ type: "stage_change", stage: "responding", label: "Generating response..." });
                }
                const text = chunk.delta.text;
                fullContent += text;
                onUpdate({ type: "content_delta", text });
            } else if (chunk.type === "content_block_start" && chunk.content_block.type === "tool_use") {
                onUpdate({ type: "stage_change", stage: "calling_tool", label: "Using tool..." });
                toolUse = {
                    id: chunk.content_block.id,
                    name: chunk.content_block.name,
                    input: "",
                };
                onUpdate({
                    type: "tool_call_delta",
                    index: chunk.index,
                    id: chunk.content_block.id,
                    name: chunk.content_block.name,
                });
            } else if (chunk.type === "content_block_delta" && chunk.delta.type === "input_json_delta") {
                if (toolUse) {
                    toolUse.input += chunk.delta.partial_json;
                    onUpdate({
                        type: "tool_call_delta",
                        index: chunk.index,
                        argumentsDelta: chunk.delta.partial_json,
                    });
                }
            } else if (chunk.type === "message_delta" && chunk.usage) {
                onUpdate({
                    type: "usage",
                    usage: {
                        inputTokens: chunk.usage.input_tokens ?? undefined,
                        outputTokens: chunk.usage.output_tokens ?? undefined,
                        totalTokens: (chunk.usage.input_tokens ?? 0) + (chunk.usage.output_tokens ?? 0),
                    }
                });
            }
        }

        const endTime = Date.now();
        onUpdate({ type: "run_completed", timestamp: endTime, durationMs: endTime - startTime });

        if (toolUse) {
            try {
                return {
                    role: "assistant",
                    content: fullContent,
                    tool_use: {
                        id: toolUse.id,
                        name: toolUse.name,
                        input: JSON.parse(JsonUtils.repairJson(toolUse.input)),
                    },
                };
            } catch (e) {
                console.error("Failed to parse tool input json", e);
                throw e;
            }
        }

        return {
            role: "assistant",
            content: fullContent,
        };
    }

    /**
     * Efficiently estimates tokens via character count.
     * Uses ConfigService.getTokensPerChar() (default 0.25 tokens/char).
     */
    estimateTokens(text: string): number {
        const tokensPerChar = ConfigService.getTokensPerChar();
        return Math.ceil(text.length * tokensPerChar);
    }

    async listModels(): Promise<{ id: string, name: string }[]> {
        return [
            { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet (Latest)' },
            { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku' },
            { id: 'claude-3-opus-20240229', name: 'Claude 3 Opus' },
            { id: 'claude-3-sonnet-20240229', name: 'Claude 3 Sonnet' },
            { id: 'claude-3-haiku-20240307', name: 'Claude 3 Haiku' },
        ];
    }
}
