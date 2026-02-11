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

    // Pre-compiled regex patterns for standard keys to avoid excessive GC
    private static readonly KEY_PATTERNS = new Map<string, RegExp>([
        ['"path":', /[{"\s,]"path":/],
        ['"content":', /[{"\s,]"content":/],
        ['"old_content":', /[{"\s,]"old_content":/],
        ['"search":', /[{"\s,]"search":/],
        ['"replace":', /[{"\s,]"replace":/]
    ]);

    private static readonly LINE_START_REGEX = /[{"\s,]"line_start"\s*:\s*(\d+)/;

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

        // Hardened numeric parsing for line_start (ensure it's a key-value pair)
        const lineStartMatch = buffer.match(PureStreamParser.LINE_START_REGEX);
        if (lineStartMatch) {
            result.line_start = parseInt(lineStartMatch[1]);
        }

        return result;
    }

    private extractString(buffer: string, key: string): string | undefined {
        // Find keys preceded by curly braces or commas to ensure they are property names
        let keyPattern = PureStreamParser.KEY_PATTERNS.get(key);
        if (!keyPattern) {
            keyPattern = new RegExp(`[{"\\s,]${key}`);
        }

        const keyMatch = buffer.match(keyPattern);
        if (!keyMatch || keyMatch.index === undefined) return undefined;

        const start = keyMatch.index + keyMatch[0].length;
        const firstQuote = buffer.indexOf('"', start);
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
        return str.replace(/\\(u[0-9a-fA-F]{4}|[^u])/g, (_, escape) => {
            if (escape.startsWith('u')) {
                return String.fromCharCode(parseInt(escape.substring(1), 16));
            }
            switch (escape) {
                case 'n': return '\n';
                case 'r': return '\r';
                case 't': return '\t';
                case 'b': return '\b';
                case 'f': return '\f';
                case '"': return '"';
                case '\\': return '\\';
                case '/': return '/';
                default: return escape;
            }
        });
    }

    public clear(toolCallId: string) {
        this.buffers.delete(toolCallId);
    }

    public clearAll() {
        this.buffers.clear();
    }
}
