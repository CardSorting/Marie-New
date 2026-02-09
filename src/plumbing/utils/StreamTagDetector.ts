import { PrefixTree } from "./PrefixTree";

export class StreamTagDetector {
    private buffer: string = "";
    private static readonly MAX_BUFFER_SIZE = 100000; // 100k chars safety limit

    // Tags we want to detect.
    // We strictly look for the start of a tool block or the end of one.
    // Also includes Llama 3 variations and control tokens.
    private tags: string[] = [
        "<|tool_call_begin|>",
        "<|tool_call_end|>",
        "<|tool_call_id|>",           // Some models emit tool IDs separately
        "<|tool_call_argument_begin|>",
        "<|tool_call_arguments_begin|>", // Plural variant
        "<tool>",
        "</tool>",
        "<function_calls>",
        "</function_calls>",
        "<invoke",
        "</invoke>",
        "<thought>",
        "</thought>",
        "<tool_code>",
        "</tool_code>",
        "<tool_call>",
        "</tool_call>",
        "<|eot_id|>",                 // End of turn marker
        "<|start_header_id|>",        // Header start marker
        "<|end_header_id|>"           // Header end marker
    ];

    private prefixTree: PrefixTree;

    constructor() {
        this.prefixTree = new PrefixTree(this.tags);
    }

    /**
     * Processes a chunk of text and returns a status indicating what happened.
     * 
     * - 'tag': A full tag was found. The returned `text` is content BEFORE the tag. `tag` is the tag itself.
     *          The buffer will contain any remainder AFTER the tag for the next call.
     * - 'incomplete': A partial tag was found at the end. `text` is the safe content before it. 
     *                 The buffer holds the partial tag.
     * - 'content': No tags found. `text` Is the full content. Buffer is empty.
     */
    public process(chunk: string): { type: 'content' | 'incomplete' | 'tag', text: string, tag?: string, fuzzyMatch?: boolean } {
        this.buffer += chunk;

        // --- Buffer Growth Safety ---
        if (this.buffer.length > StreamTagDetector.MAX_BUFFER_SIZE) {
            console.error("[Marie] StreamTagDetector buffer exceeded safety limit. Flushing.");
            const flushed = this.buffer;
            this.buffer = "";
            return { type: 'content', text: flushed };
        }

        // 1. Check if we have any FULL tags using prefix tree (O(k) complexity)
        const tagMatch = this.prefixTree.findEarliestTag(this.buffer);

        if (tagMatch) {
            // Found a tag!
            // Emit content up to tag
            const content = this.buffer.substring(0, tagMatch.index);
            // Remove content + tag from buffer, keep remainder
            this.buffer = this.buffer.substring(tagMatch.index + tagMatch.tag.length);

            console.log(`[Marie] Tag detected: ${tagMatch.tag} at index ${tagMatch.index}`);
            return { type: 'tag', text: content, tag: tagMatch.tag };
        }

        // 2. Check for partial tags at the end using prefix tree
        const partialLength = this.prefixTree.findLongestPartialAtEnd(this.buffer);

        if (partialLength > 0) {
            // We have a partial tag at the end.
            // Emit everything before it.
            const unsafeStart = this.buffer.length - partialLength;
            const content = this.buffer.substring(0, unsafeStart);
            this.buffer = this.buffer.substring(unsafeStart); // Keep the partial
            return { type: 'incomplete', text: content };
        }

        // 3. Fuzzy matching for malformed tags (last resort)
        // Only check the last 50 chars to avoid performance hit
        const fuzzyCheckLength = Math.min(50, this.buffer.length);
        const recentBuffer = this.buffer.substring(this.buffer.length - fuzzyCheckLength);

        // Look for something that looks like a tag pattern but might be malformed
        const malformedTagPattern = /<\|[\w_]{3,}[|>]?|<\/?[\w]{3,}>?/g;
        const matches = Array.from(recentBuffer.matchAll(malformedTagPattern));

        if (matches.length > 0) {
            const lastMatch = matches[matches.length - 1];
            const potentialTag = lastMatch[0];
            const similarTags = this.prefixTree.findSimilarTags(potentialTag, 2);

            if (similarTags.length > 0) {
                // Found a fuzzy match - treat it as if it were the correct tag
                const correctedTag = similarTags[0];
                const matchIndex = this.buffer.length - fuzzyCheckLength + lastMatch.index!;
                const content = this.buffer.substring(0, matchIndex);
                this.buffer = this.buffer.substring(matchIndex + potentialTag.length);

                console.warn(`[Marie] Fuzzy tag match: "${potentialTag}" → "${correctedTag}"`);
                return { type: 'tag', text: content, tag: correctedTag, fuzzyMatch: true };
            }
        }

        // 4. No tags, no partials, no fuzzy matches. Emit all.
        const allContent = this.buffer;
        this.buffer = "";
        return { type: 'content', text: allContent };
    }

    /**
     * Resets the internal buffer. Useful for cleanup between sessions.
     */
    public reset(): void {
        this.buffer = "";
    }

    /**
     * Returns the current buffer size for monitoring.
     */
    public getBufferSize(): number {
        return this.buffer.length;
    }
}
