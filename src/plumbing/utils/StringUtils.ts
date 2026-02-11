export class StringUtils {
    /**
     * Calculates Levenshtein distance between two strings.
     */
    static levenshtein(a: string, b: string): number {
        // Ensure 'a' is the shorter string so we only allocate O(min(n,m)) space
        if (a.length > b.length) { const t = a; a = b; b = t; }
        const aLen = a.length;
        const bLen = b.length;
        if (aLen === 0) return bLen;

        let prev = new Array<number>(aLen + 1);
        let curr = new Array<number>(aLen + 1);
        for (let j = 0; j <= aLen; j++) prev[j] = j;

        for (let i = 1; i <= bLen; i++) {
            curr[0] = i;
            for (let j = 1; j <= aLen; j++) {
                if (b[i - 1] === a[j - 1]) {
                    curr[j] = prev[j - 1];
                } else {
                    curr[j] = Math.min(prev[j - 1], curr[j - 1], prev[j]) + 1;
                }
            }
            // Swap rows (reuse prev array on next iteration)
            const tmp = prev; prev = curr; curr = tmp;
        }
        return prev[aLen];
    }

    /**
     * Calculates similarity (0-1) between two strings using Levenshtein distance.
     */
    static similarity(a: string, b: string): number {
        const maxLength = Math.max(a.length, b.length);
        if (maxLength === 0) return 1.0;
        return (maxLength - this.levenshtein(a, b)) / maxLength;
    }

    /**
     * Safely extracts text from AI message content which can be a string or array of blocks.
     */
    static extractText(content: any): string {
        if (content === null || content === undefined) return '';
        if (typeof content === 'string') return content;
        if (Array.isArray(content)) {
            return content
                .filter(block => block && block.type === 'text')
                .map(block => block.text || '')
                .join(' ');
        }
        return '';
    }
}
