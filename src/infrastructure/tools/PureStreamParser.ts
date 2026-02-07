export interface PartialToolInput {
    path?: string;
    content?: string;
    old_content?: string;
    line_start?: number;
    search?: string;
    replace?: string;
}

/**
 * A pure logical parser for streaming tool call JSON.
 * Zero external dependencies, focused solely on stateful string transformation.
 */
export class PureStreamParser {
    private buffers = new Map<string, string>();

    public append(toolCallId: string, delta: string): PartialToolInput {
        const currentBuffer = (this.buffers.get(toolCallId) || "") + delta;
        this.buffers.set(toolCallId, currentBuffer);
        return this.parse(currentBuffer);
    }

    private parse(buffer: string): PartialToolInput {
        const result: PartialToolInput = {};

        result.path = this.extractString(buffer, '"path":');
        result.content = this.extractString(buffer, '"content":');
        result.old_content = this.extractString(buffer, '"old_content":');
        result.search = this.extractString(buffer, '"search":');
        result.replace = this.extractString(buffer, '"replace":');

        const lineStartMatch = buffer.match(/"line_start"\s*:\s*(\d+)/);
        if (lineStartMatch) {
            result.line_start = parseInt(lineStartMatch[1]);
        }

        return result;
    }

    private extractString(buffer: string, key: string): string | undefined {
        const start = buffer.indexOf(key);
        if (start === -1) return undefined;

        const firstQuote = buffer.indexOf('"', start + key.length);
        if (firstQuote === -1) return undefined;

        let rawContent = buffer.substring(firstQuote + 1);
        const closingQuoteIndex = this.findClosingQuote(rawContent);

        if (closingQuoteIndex !== -1) {
            return this.unescape(rawContent.substring(0, closingQuoteIndex));
        } else {
            return this.unescape(rawContent);
        }
    }

    private findClosingQuote(str: string): number {
        for (let i = 0; i < str.length; i++) {
            if (str[i] === '"') {
                let backslashes = 0;
                for (let j = i - 1; j >= 0 && str[j] === '\\'; j--) {
                    backslashes++;
                }
                if (backslashes % 2 === 0) return i;
            }
        }
        return -1;
    }

    private unescape(str: string): string {
        return str
            .replace(/\\n/g, '\n')
            .replace(/\\r/g, '\r')
            .replace(/\\"/g, '"')
            .replace(/\\t/g, '\t')
            .replace(/\\\\/g, '\\');
    }

    public clear(toolCallId: string) {
        this.buffers.delete(toolCallId);
    }

    public clearAll() {
        this.buffers.clear();
    }
}
