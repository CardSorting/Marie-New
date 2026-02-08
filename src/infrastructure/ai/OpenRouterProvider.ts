import { AIProvider, AIRequestParams, AIResponse, AIStreamEvent } from "./AIProvider";
import { ConfigService } from "../config/ConfigService";
import { getErrorMessage } from "../../plumbing/utils/ErrorUtils";

interface OpenRouterMessage {
    role: string;
    content: string | null; // Content can be null if tool_calls are present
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
    error?: {
        message: string;
        code?: string;
        metadata?: unknown;
    };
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
                "HTTP-Referer": "https://github.com/bozoegg/Marie-New",
                "X-Title": "Marie-New VS Code Extension",
                "Content-Type": "application/json",
                // Explicitly request JSON response for non-streaming
                "Accept": "application/json"
            },
            body: JSON.stringify({
                model: params.model,
                messages: this.getOpenAiMessages(params),
                tools: this.getOpenAiTools(params),
                max_tokens: params.max_tokens || 1024,
            })
        });

        if (!response.ok) {
            let errorMsg = `OpenRouter API error: ${response.status} ${response.statusText}`;
            try {
                const errorJson = await response.json() as OpenRouterResponse;
                if (errorJson.error?.message) {
                    errorMsg = `OpenRouter API error: ${errorJson.error.message}`;
                }
            } catch (e) {
                // Ignore JSON parse error on error response, fallback to text
                const text = await response.text().catch(() => "");
                if (text) errorMsg += ` - ${text}`;
            }
            throw new Error(errorMsg);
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
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 120000); // 120s timeout

        try {
            const response = await fetch(`${this.baseUrl}/chat/completions`, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${this.apiKey}`,
                    "HTTP-Referer": "https://github.com/bozoegg/Marie-New",
                    "X-Title": "Marie-New VS Code Extension",
                    "Content-Type": "application/json",
                    // Explicitly request event stream
                    "Accept": "text/event-stream",
                    "Cache-Control": "no-cache",
                    "Connection": "keep-alive"
                },
                body: JSON.stringify({
                    model: params.model,
                    messages: this.getOpenAiMessages(params),
                    tools: this.getOpenAiTools(params),
                    max_tokens: params.max_tokens || 1024,
                    stream: true,
                    include_reasoning: true // Important for having thinking tokens
                }),
                signal: controller.signal
            });

            if (!response.ok) {
                let errorMsg = `OpenRouter API error: ${response.status} ${response.statusText}`;
                try {
                    const errorJson = await response.json() as OpenRouterResponse;
                    if (errorJson.error?.message) {
                        errorMsg = `OpenRouter API error: ${errorJson.error.message}`;
                    }
                } catch (e) {
                    const text = await response.text().catch(() => "");
                    if (text) errorMsg += ` - ${text}`;
                }
                throw new Error(errorMsg);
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
            let buffer = ""; // Buffer for handling split chunks

            onUpdate({ type: "run_started", timestamp: startTime });
            onUpdate({ type: "stage_change", stage: "thinking", label: "Processing request..." });

            let llamaToolMode = false;
            let llamaBuffer = "";

            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    const chunk = decoder.decode(value, { stream: true });
                    buffer += chunk;

                    const lines = buffer.split('\n');
                    buffer = lines.pop() || ""; // Keep incomplete line

                    for (const line of lines) {
                        const trimmedLine = line.trim();
                        // 1. Skip empty lines
                        if (!trimmedLine) continue;

                        // 2. Skip comments (common in SSE)
                        if (trimmedLine.startsWith(':')) continue;

                        if (trimmedLine.startsWith('data: ')) {
                            const dataStr = trimmedLine.slice(6);
                            if (dataStr === '[DONE]') continue;

                            try {
                                const data = JSON.parse(dataStr);
                                if (!data.choices || data.choices.length === 0) continue;
                                const choice = data.choices[0];
                                const delta = choice.delta;

                                // Safety check for null delta (shouldn't happen but be safe)
                                if (!delta) continue;

                                // --- Handle Content & Llama 3 Tool Fallback ---
                                if (delta.content) {
                                    const content = delta.content;

                                    // Check for start of tool section
                                    if (content.includes('<|tool_calls_section_begin|>')) {
                                        llamaToolMode = true;
                                        onUpdate({ type: "stage_change", stage: "calling_tool", label: "Using tool..." });
                                    }

                                    if (llamaToolMode) {
                                        llamaBuffer += content;

                                        // Process tokens in buffer
                                        // Simple regex-based extraction for now since it usually comes in one or few chunks
                                        // We want to extract: function name and arguments

                                        // Check for end
                                        if (content.includes('<|tool_calls_section_end|>')) {
                                            llamaToolMode = false;

                                            // Parse the accumulated buffer
                                            // Format: <|tool_call_begin|> function_name <|tool_call_argument_begin|> {args} <|tool_call_end|>

                                            const toolCallsRegex = /<\|tool_call_begin\|>\s*([\w\.]+)(?::\d+)?\s*<\|tool_call_argument_begin\|>\s*({[\s\S]*?})\s*<\|tool_call_end\|>/g;
                                            let match;
                                            let index = 0;

                                            while ((match = toolCallsRegex.exec(llamaBuffer)) !== null) {
                                                const rawName = match[1];
                                                // Strip 'functions.' prefix if present (common in Llama 3)
                                                const name = rawName.replace(/^functions\./, '');
                                                const args = match[2];

                                                // Emit tool call
                                                onUpdate({
                                                    type: "tool_call_delta",
                                                    index: index,
                                                    id: `call_${Date.now()}_${index}`,
                                                    name: name,
                                                    argumentsDelta: args
                                                });

                                                // Store for final return
                                                toolCalls[index] = {
                                                    id: `call_${Date.now()}_${index}`,
                                                    name: name,
                                                    arguments: args
                                                };

                                                index++;
                                            }

                                            // Clear buffer after processing
                                            llamaBuffer = "";
                                        }

                                        // In tool mode, we do NOT emit content delta
                                        continue;
                                    }

                                    if (!hasStartedContent) {
                                        hasStartedContent = true;
                                        onUpdate({ type: "stage_change", stage: "responding", label: "Generating response..." });
                                    }
                                    fullContent += content;
                                    onUpdate({ type: "content_delta", text: content });
                                }

                                // --- Handle Reasoning (Thinking Tokens) ---
                                // Different Providers might use different fields, we check standard ones
                                const reasoningText = delta.reasoning || delta.reasoning_content || (data.usage?.reasoning_tokens ? "" : null);
                                if (typeof reasoningText === 'string' && reasoningText.length > 0) {
                                    onUpdate({ type: "reasoning_delta", text: reasoningText });
                                }

                                // --- Handle Standard Tool Calls ---
                                if (delta.tool_calls) {
                                    onUpdate({ type: "stage_change", stage: "calling_tool", label: "Using tool..." });
                                    for (const toolCall of delta.tool_calls) {
                                        const index = toolCall.index;
                                        // Initialize if new index
                                        if (!toolCalls[index]) {
                                            toolCalls[index] = {
                                                id: toolCall.id || "",
                                                name: toolCall.function?.name || "",
                                                arguments: ""
                                            };
                                        } else {
                                            // Defensive update
                                            if (toolCall.id) toolCalls[index].id = toolCall.id;
                                            if (toolCall.function?.name) toolCalls[index].name += toolCall.function.name;
                                        }

                                        // Accumulate arguments
                                        if (toolCall.function?.arguments) {
                                            toolCalls[index].arguments += toolCall.function.arguments;
                                            onUpdate({
                                                type: "tool_call_delta",
                                                index,
                                                id: toolCall.id,
                                                name: toolCall.function?.name,
                                                argumentsDelta: toolCall.function.arguments,
                                            });
                                        } else {
                                            // Signal tool usage even if no arguments delta (e.g. initial frame)
                                            if (toolCall.id || toolCall.function?.name) {
                                                onUpdate({
                                                    type: "tool_call_delta",
                                                    index,
                                                    id: toolCall.id,
                                                    name: toolCall.function?.name,
                                                });
                                            }
                                        }
                                    }
                                }

                                // --- Handle Usage ---
                                if (data.usage) {
                                    onUpdate({
                                        type: "usage",
                                        usage: {
                                            inputTokens: data.usage.prompt_tokens,
                                            outputTokens: data.usage.completion_tokens,
                                            totalTokens: data.usage.total_tokens,
                                            reasoningTokens: data.usage.reasoning_tokens,
                                        }
                                    });
                                }
                            } catch (e) {
                                console.error("Error parsing OpenRouter stream chunk:", e, "Chunk:", trimmedLine);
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
                    // Propagate error to let the system know tool execution failed
                    throw new Error(`Failed to parse tool arguments for ${firstTool.name}: ${firstTool.arguments} - ${getErrorMessage(e)}`);
                }
            }

            return {
                role: "assistant",
                content: fullContent
            };
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') {
                throw new Error("OpenRouter request timed out after 120 seconds.");
            }
            throw error;
        } finally {
            clearTimeout(timeoutId);
        }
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
                let textContent = "";
                const tools: { id: string; type: "function"; function: { name: string; arguments: string } }[] = [];

                for (const block of msg.content) {
                    if (block.type === 'text') {
                        textContent += block.text;
                    } else if (block.type === 'tool_use') {
                        tools.push({
                            id: block.id,
                            type: "function",
                            function: {
                                name: block.name,
                                arguments: JSON.stringify(block.input)
                            }
                        });
                    } else if (block.type === 'tool_result') {
                        messages.push({
                            role: "tool",
                            tool_call_id: block.tool_use_id,
                            content: typeof block.content === 'string' ? block.content : JSON.stringify(block.content)
                        });
                    }
                }

                if (msg.role === 'assistant' && (textContent || tools.length > 0)) {
                    const message: OpenRouterMessage = {
                        role: "assistant",
                        content: textContent || null,
                    };
                    if (tools.length > 0) {
                        message.tool_calls = tools;
                    }
                    messages.push(message);
                } else if (msg.role === 'user' && textContent) {
                    messages.push({ role: "user", content: textContent });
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
                // Try to parse error details if possible
                const text = await response.text();
                throw new Error(`${response.status} ${response.statusText} - ${text}`);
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
