export class StringUtils {
    /**
     * Calculates Levenshtein distance between two strings.
     */
    static levenshtein(a: string, b: string): number {
        const matrix = [];

        for (let i = 0; i <= b.length; i++) matrix[i] = [i];
        for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

        for (let i = 1; i <= b.length; i++) {
            for (let j = 1; j <= a.length; j++) {
                if (b.charAt(i - 1) === a.charAt(j - 1)) {
                    matrix[i][j] = matrix[i - 1][j - 1];
                } else {
                    matrix[i][j] = Math.min(
                        matrix[i - 1][j - 1] + 1, // substitution
                        matrix[i][j - 1] + 1,     // insertion
                        matrix[i - 1][j] + 1      // deletion
                    );
                }
            }
        }

        return matrix[b.length][a.length];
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
