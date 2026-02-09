export class StreamTagDetector {
    private buffer: string = "";
    // Tags we want to detect.
    // We strictly look for the start of a tool block or the end of one.
    private tags: string[] = [
        "<|tool_call_begin|>",
        "<|tool_call_end|>",
        "<tool>",
        "</tool>"
    ];

    /**
     * Processes a chunk of text and returns a status indicating what happened.
     * 
     * - 'tag': A full tag was found. The returned `text` is content BEFORE the tag. `tag` is the tag itself.
     *          The buffer will contain any remainder AFTER the tag for the next call.
     * - 'incomplete': A partial tag was found at the end. `text` is the safe content before it. 
     *                 The buffer holds the partial tag.
     * - 'content': No tags found. `text` Is the full content. Buffer is empty.
     */
    public process(chunk: string): { type: 'content' | 'incomplete' | 'tag', text: string, tag?: string } {
        this.buffer += chunk;

        // 1. Check if we have any FULL tags
        let earliestTagIndex = Infinity;
        let detectedTag = "";

        for (const tag of this.tags) {
            const idx = this.buffer.indexOf(tag);
            if (idx !== -1 && idx < earliestTagIndex) {
                earliestTagIndex = idx;
                detectedTag = tag;
            }
        }

        if (detectedTag) {
            // Found a tag!
            // Emit content up to tag
            const content = this.buffer.substring(0, earliestTagIndex);
            // Remove content + tag from buffer, keep remainder
            this.buffer = this.buffer.substring(earliestTagIndex + detectedTag.length);

            return { type: 'tag', text: content, tag: detectedTag };
        }

        // 2. Check for partial tags at the end
        // Only if no full tag was found
        let bestPartialLength = 0;

        for (const tag of this.tags) {
            for (let i = 1; i < tag.length; i++) {
                const partial = tag.slice(0, i);
                if (this.buffer.endsWith(partial)) {
                    if (partial.length > bestPartialLength) {
                        bestPartialLength = partial.length;
                    }
                }
            }
        }

        if (bestPartialLength > 0) {
            // We have a partial tag at the end.
            // Emit everything before it.
            const unsafeStart = this.buffer.length - bestPartialLength;
            const content = this.buffer.substring(0, unsafeStart);
            this.buffer = this.buffer.substring(unsafeStart); // Keep the partial
            return { type: 'incomplete', text: content };
        }

        // 3. No tags, no partials. Emit all.
        const allContent = this.buffer;
        this.buffer = "";
        return { type: 'content', text: allContent };
    }
}
