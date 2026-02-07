import Anthropic from "@anthropic-ai/sdk";
import { AIProvider, AIRequestParams, AIResponse } from "./AIProvider";
import { ConfigService } from "../config/ConfigService";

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
