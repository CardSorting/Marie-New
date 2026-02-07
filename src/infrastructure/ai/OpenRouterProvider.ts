import { AIProvider, AIRequestParams, AIResponse, AIStreamEvent } from "./AIProvider";
import { ConfigService } from "../config/ConfigService";
import { getErrorMessage } from "../../plumbing/utils/ErrorUtils";

interface OpenRouterMessage {
    role: string;
    content: string;
    tool_calls?: {
        id: string;
        type: "function";
        function: {
            name: string;
            arguments: string;
        };
    }[];
    tool_call_id?: string;
}

interface OpenRouterResponse {
    choices: {
        message: {
            content: string | null;
            tool_calls?: {
                id: string;
                type: "function";
                function: {
                    name: string;
                    arguments: string;
                };
            }[];
        };
    }[];
}

export class OpenRouterProvider implements AIProvider {
    private apiKey: string;
    private baseUrl = "https://openrouter.ai/api/v1";

    constructor(apiKey: string) {
        this.apiKey = apiKey;
    }

    async createMessage(params: AIRequestParams): Promise<AIResponse> {
        const response = await fetch(`${this.baseUrl}/chat/completions`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${this.apiKey}`,
                // Identification for OpenRouter analytics & rankings
                "HTTP-Referer": "https://github.com/bozoegg/Marie-New",
                "X-Title": "Marie-New VS Code Extension",
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: params.model,
                messages: this.getOpenAiMessages(params),
                tools: this.getOpenAiTools(params),
                max_tokens: params.max_tokens || 1024,
            })
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`OpenRouter API error: ${error}`);
        }

        const data = await response.json() as OpenRouterResponse;

        if (!data.choices || data.choices.length === 0) {
            throw new Error("OpenRouter API returned no choices.");
        }

        const choice = data.choices[0].message;

        if (choice.tool_calls && choice.tool_calls.length > 0) {
            const toolCall = choice.tool_calls[0];
            try {
                return {
                    role: "assistant",
                    content: choice.content || "",
                    tool_use: {
                        id: toolCall.id,
                        name: toolCall.function.name,
                        input: JSON.parse(toolCall.function.arguments),
                    },
                };
            } catch (error: unknown) {
                console.error("Failed to parse tool arguments from OpenRouter:", getErrorMessage(error));
                // Fallback to plain text if tool arguments are malformed
                return {
                    role: "assistant",
                    content: choice.content || `(Message error: Malformed tool arguments - ${getErrorMessage(error)})`,
                };
            }
        }

        return {
            role: "assistant",
            content: choice.content || "",
        };

    }

    async createMessageStream(params: AIRequestParams, onUpdate: (event: AIStreamEvent) => void): Promise<AIResponse> {
        const response = await fetch(`${this.baseUrl}/chat/completions`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${this.apiKey}`,
                "HTTP-Referer": "https://github.com/bozoegg/Marie-New",
                "X-Title": "Marie-New VS Code Extension",
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: params.model,
                messages: this.getOpenAiMessages(params),
                tools: this.getOpenAiTools(params),
                max_tokens: params.max_tokens || 1024,
                stream: true
            })
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`OpenRouter API error: ${error}`);
        }

        if (!response.body) {
            throw new Error("OpenRouter API returned no body for streaming.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullContent = "";
        let toolCalls: Record<number, { id: string; name: string; arguments: string }> = {};
        const startTime = Date.now();
        let hasStartedContent = false;

        onUpdate({ type: "run_started", timestamp: startTime });
        onUpdate({ type: "stage_change", stage: "thinking", label: "Processing request..." });

        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split('\n');

                for (const line of lines) {
                    if (line.startsWith('data: ') && line !== 'data: [DONE]') {
                        try {
                            const data = JSON.parse(line.slice(6));
                            const choice = data.choices[0];

                            if (choice.delta.content) {
                                if (!hasStartedContent) {
                                    hasStartedContent = true;
                                    onUpdate({ type: "stage_change", stage: "responding", label: "Generating response..." });
                                }
                                fullContent += choice.delta.content;
                                onUpdate({ type: "content_delta", text: choice.delta.content });
                            }

                            const reasoningText = choice.delta.reasoning || choice.delta.reasoning_content || choice.delta.reasoning_summary;
                            if (typeof reasoningText === 'string' && reasoningText.length > 0) {
                                onUpdate({ type: "reasoning_delta", text: reasoningText });
                            }

                            if (choice.delta.tool_calls) {
                                onUpdate({ type: "stage_change", stage: "calling_tool", label: "Using tool..." });
                                for (const toolCall of choice.delta.tool_calls) {
                                    const index = toolCall.index;
                                    if (!toolCalls[index]) {
                                        toolCalls[index] = {
                                            id: toolCall.id || "",
                                            name: toolCall.function?.name || "",
                                            arguments: ""
                                        };
                                    }
                                    if (toolCall.function?.arguments) {
                                        toolCalls[index].arguments += toolCall.function.arguments;
                                    }

                                    onUpdate({
                                        type: "tool_call_delta",
                                        index,
                                        id: toolCall.id,
                                        name: toolCall.function?.name,
                                        argumentsDelta: toolCall.function?.arguments,
                                    });
                                }
                            }

                            if (data.usage) {
                                const promptTokens = data.usage.prompt_tokens;
                                const completionTokens = data.usage.completion_tokens;
                                onUpdate({
                                    type: "usage",
                                    usage: {
                                        inputTokens: promptTokens,
                                        outputTokens: completionTokens,
                                        totalTokens: data.usage.total_tokens,
                                        reasoningTokens: data.usage.reasoning_tokens ?? data.usage.reasoningTokens,
                                    }
                                });
                            }
                        } catch (e) {
                            console.error("Error parsing OpenRouter stream chunk:", e);
                        }
                    }
                }
            }
        } finally {
            reader.releaseLock();
        }

        const endTime = Date.now();
        onUpdate({ type: "run_completed", timestamp: endTime, durationMs: endTime - startTime });

        // Check for tool use
        const toolCallIndexes = Object.keys(toolCalls);
        if (toolCallIndexes.length > 0) {
            // For now, only support single tool call as per interface
            const firstTool = toolCalls[parseInt(toolCallIndexes[0])];
            try {
                return {
                    role: "assistant",
                    content: fullContent,
                    tool_use: {
                        id: firstTool.id,
                        name: firstTool.name,
                        input: JSON.parse(firstTool.arguments)
                    }
                };
            } catch (e) {
                console.error("Failed to parse tool arguments", e);
                // Fallback
                return {
                    role: "assistant",
                    content: fullContent
                }
            }
        }

        return {
            role: "assistant",
            content: fullContent
        };
    }

    private getOpenAiMessages(params: AIRequestParams): OpenRouterMessage[] {
        const messages: OpenRouterMessage[] = [];
        if (params.system) {
            messages.push({ role: "system", content: params.system });
        }

        for (const msg of params.messages) {
            if (typeof msg.content === 'string') {
                messages.push({ role: msg.role, content: msg.content });
            } else if (Array.isArray(msg.content)) {
                // Map Anthropic content blocks to OpenAI format
                for (const block of msg.content) {
                    if (block.type === 'text') {
                        messages.push({ role: msg.role, content: block.text });
                    } else if (block.type === 'tool_use') {
                        messages.push({
                            role: "assistant",
                            content: "",
                            tool_calls: [{
                                id: block.id,
                                type: "function",
                                function: {
                                    name: block.name,
                                    arguments: JSON.stringify(block.input)
                                }
                            }]
                        });
                    } else if (block.type === 'tool_result') {
                        messages.push({
                            role: "tool",
                            tool_call_id: block.tool_use_id,
                            content: typeof block.content === 'string' ? block.content : JSON.stringify(block.content)
                        });
                    }
                }
            }
        }
        return messages;
    }

    private getOpenAiTools(params: AIRequestParams) {
        if (!params.tools) return undefined;
        return params.tools.map(tool => ({
            type: "function",
            function: {
                name: tool.name,
                description: tool.description,
                parameters: tool.input_schema
            }
        }));
    }

    estimateTokens(text: string): number {
        const tokensPerChar = ConfigService.getTokensPerChar();
        return Math.ceil(text.length * tokensPerChar);
    }

    async listModels(): Promise<{ id: string, name: string }[]> {
        try {
            const response = await fetch(`${this.baseUrl}/models`);
            if (!response.ok) {
                throw new Error(`Failed to fetch models: ${response.statusText}`);
            }
            const data = await response.json() as { data: { id: string, name?: string }[] };
            return data.data.map((m) => ({
                id: m.id,
                name: m.name || m.id
            }));
        } catch (error: unknown) {
            console.error('Error fetching OpenRouter models:', getErrorMessage(error));
            // Fallback to a small list if fetch fails
            return [
                { id: 'anthropic/claude-3.5-sonnet', name: 'Claude 3.5 Sonnet' },
                { id: 'google/gemini-2.0-flash-001', name: 'Gemini 2.0 Flash' },
                { id: 'meta-llama/llama-3.3-70b-instruct', name: 'Llama 3.3 70B' },
            ];
        }
    }
}
