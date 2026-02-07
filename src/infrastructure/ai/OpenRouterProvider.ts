import { AIProvider, AIRequestParams, AIResponse } from "./AIProvider";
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
