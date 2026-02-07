import Anthropic from "@anthropic-ai/sdk";

export interface JsonObjectSchema {
    type: "object";
    properties?: Record<string, unknown>;
    required?: string[];
    [key: string]: unknown;
}

export interface AIProviderTool {
    name: string;
    description: string;
    input_schema: JsonObjectSchema;
}

export interface AIProvider {
    createMessage(params: AIRequestParams): Promise<AIResponse>;
    /**
     * Quickly estimate tokens based on character count (heuristic).
     * Not as accurate as a true tokenizer but avoids heavy dependencies.
     */
    estimateTokens(text: string): number;
    listModels(): Promise<{ id: string, name: string }[]>;
}

export interface AIRequestParams {
    model: string;
    system?: string;
    messages: Anthropic.MessageParam[];
    tools?: AIProviderTool[];
    max_tokens?: number;
}

export interface AIResponse {
    content: string;
    role: "assistant";
    tool_use?: ToolUse;
}

export interface ToolUse {
    id: string;
    name: string;
    input: Record<string, unknown>;
}
