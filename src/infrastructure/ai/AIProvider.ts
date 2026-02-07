import Anthropic from "@anthropic-ai/sdk";

export interface AIProvider {
    createMessage(params: AIRequestParams): Promise<AIResponse>;
    estimateTokens(text: string): number;
    listModels(): Promise<{ id: string, name: string }[]>;
}

export interface AIRequestParams {
    model: string;
    system?: string;
    messages: Anthropic.MessageParam[];
    tools?: any[];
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
    input: any;
}
