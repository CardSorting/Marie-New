/**
 * Utilities for handling shaky AI-generated JSON and non-standard tool call formats.
 */

export interface ExtractedToolCall {
    name: string;
    input: any;
    id?: string;
    repaired?: boolean;
}

export class JsonUtils {
    /**
     * Repairs truncated or unclosed JSON strings.
     * Returns the repaired string and a flag indicating if any changes were made.
     */
    public static repairJsonDetailed(json: string): { repaired: string, wasFixed: boolean } {
        let repaired = json.trim();
        if (!repaired) return { repaired: "{}", wasFixed: false };

        let wasFixed = false;
        const original = repaired;

        // Pre-processing: Fix unquoted keys or single quotes
        repaired = repaired.replace(/'/g, '"');

        let isInsideString = false;
        let stack: string[] = [];
        let i = 0;

        while (i < repaired.length) {
            const char = repaired[i];
            const prevChar = i > 0 ? repaired[i - 1] : '';
            const isEscaped = prevChar === '\\';

            if (char === '"' && !isEscaped) {
                isInsideString = !isInsideString;
            } else if (!isInsideString) {
                if (char === '{' || char === '[') {
                    stack.push(char);
                } else if (char === '}' || char === ']') {
                    const expected = char === '}' ? '{' : '[';
                    if (stack.length > 0 && stack[stack.length - 1] === expected) {
                        stack.pop();
                    }
                }
            }
            i++;
        }

        if (isInsideString) {
            repaired += '"';
        }

        // Close unclosed structures
        const hadUnclosed = stack.length > 0;
        while (stack.length > 0) {
            const last = stack.pop();
            if (last === '{') repaired += '}';
            else if (last === '[') repaired += ']';
        }

        // Trailing commas
        const hadTrailing = /,\s*[}\]]/.test(repaired);
        repaired = repaired.replace(/,\s*([}\]])/g, '$1');

        wasFixed = (repaired !== original) || hadUnclosed || hadTrailing || isInsideString;

        return { repaired, wasFixed };
    }

    public static repairJson(json: string): string {
        return this.repairJsonDetailed(json).repaired;
    }

    /**
     * Attempts to extract a tool call from a string that might be wrapped in tags,
     * contains noise, or use non-standard formats.
     */
    public static extractToolCall(text: string): ExtractedToolCall | null {
        let contentToParse = text;
        let isLlama = false;
        let toolName = "";

        // 1. Check for Llama 3 style tags first (more specific)
        // We look for tool_call_begin, then a name, then optional argument tag, then JSON content.
        // Some models use 'tool_call_argument_begin', others might use 'tool_call_arguments_begin' or just start JSON.
        const llamaMatch = text.match(/<\|tool_call_begin\|>\s*([\w\.]+)(?::\d+)?(?:\s*<\|tool_call_arguments?_begin\|>)?\s*([\s\S]*?)(?:\s*<\|tool_call_end\|>|$)/);

        if (llamaMatch && llamaMatch[2].trim()) {
            toolName = llamaMatch[1].replace(/^functions\./, '');
            contentToParse = llamaMatch[2];
            isLlama = true;
        } else {
            // 2. Check for <tool>...</tool>
            const toolTagMatch = text.match(/<tool>([\s\S]*?)(?:<\/tool>|$)/);
            if (toolTagMatch) {
                contentToParse = toolTagMatch[1];
            }
        }

        // 3. Clean markdown code blocks (handle truncated blocks too)
        const hasMarkdown = /```/.test(contentToParse);
        if (hasMarkdown) {
            contentToParse = contentToParse.replace(/```(?:json)?/g, '').replace(/```/g, '');
        }

        // 4. Clean preamble/postamble (text outside the first { and last })
        const firstBrace = contentToParse.indexOf('{');
        const lastBrace = contentToParse.lastIndexOf('}');

        if (firstBrace === -1) return null; // No JSON object found

        let jsonCandidate = contentToParse.substring(firstBrace);
        if (lastBrace > firstBrace) {
            // If we have a closing brace, we might want to slice up to it?
            // Actually repairJson handles trailing junk pretty well if we construct it right.
            // But stripping text after the last } is good if it exists and is guaranteed to be the end.
            // For truncated JSON, lastBrace might not be the *logical* end.
        }

        try {
            const { repaired, wasFixed } = this.repairJsonDetailed(jsonCandidate);
            const parsed = JSON.parse(repaired);

            if (isLlama) {
                return { name: toolName, input: parsed, repaired: wasFixed || hasMarkdown };
            }

            const normalized = this.normalizeToolCall(parsed);
            if (normalized) {
                // Heuristic: if we had to strip markdown or prefix, it was "repaired"
                normalized.repaired = wasFixed || hasMarkdown || (firstBrace > 0);
                return normalized;
            }
        } catch (e) {
            // console.error("Failed to parse tool content:", e);
        }

        return null;
    }

    private static normalizeToolCall(parsed: any): ExtractedToolCall | null {
        // Handle different common formats
        if (parsed.tool_name && parsed.tool_input) {
            return {
                name: parsed.tool_name,
                input: parsed.tool_input,
                id: parsed.tool_id
            };
        }

        if (parsed.name && parsed.arguments) {
            return {
                name: parsed.name,
                input: typeof parsed.arguments === 'string' ? JSON.parse(this.repairJson(parsed.arguments)) : parsed.arguments,
                id: parsed.id
            };
        }

        if (parsed.name && parsed.input) {
            return {
                name: parsed.name,
                input: parsed.input,
                id: parsed.id
            };
        }

        // Literal format: { "write_file": { ... } }
        const keys = Object.keys(parsed);
        if (keys.length === 1 && typeof parsed[keys[0]] === 'object' && !Array.isArray(parsed[keys[0]])) {
            return {
                name: keys[0],
                input: parsed[keys[0]]
            };
        }

        return null;
    }
}
