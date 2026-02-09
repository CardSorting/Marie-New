/**
 * Prefix Tree (Trie) for efficient tag detection.
 * Provides O(k) complexity for finding tags where k = input length.
 */
export class PrefixTree {
    private root: TrieNode = { children: new Map(), isEndOfTag: false };
    private tags: string[] = [];

    constructor(tags: string[]) {
        this.tags = tags;
        for (const tag of tags) {
            this.insert(tag);
        }
    }

    /**
     * Insert a tag into the trie.
     */
    private insert(tag: string): void {
        let node = this.root;
        for (const char of tag) {
            if (!node.children.has(char)) {
                node.children.set(char, { children: new Map(), isEndOfTag: false });
            }
            node = node.children.get(char)!;
        }
        node.isEndOfTag = true;
        node.tag = tag;
    }

    /**
     * Find the earliest complete tag in the text.
     * Returns { index: number, tag: string } if found, null otherwise.
     */
    public findEarliestTag(text: string): { index: number; tag: string } | null {
        let earliestIndex = Infinity;
        let earliestTag = "";

        // Try to match from each position in the text
        for (let startIdx = 0; startIdx < text.length; startIdx++) {
            const result = this.matchFromPosition(text, startIdx);
            if (result && result.index < earliestIndex) {
                earliestIndex = result.index;
                earliestTag = result.tag;
            }
        }

        return earliestTag ? { index: earliestIndex, tag: earliestTag } : null;
    }

    /**
     * Match a tag starting from a specific position.
     */
    private matchFromPosition(text: string, startIdx: number): { index: number; tag: string } | null {
        let node = this.root;
        for (let i = startIdx; i < text.length; i++) {
            const char = text[i];
            if (!node.children.has(char)) {
                return null;
            }
            node = node.children.get(char)!;
            if (node.isEndOfTag) {
                return { index: startIdx, tag: node.tag! };
            }
        }
        return null;
    }

    /**
     * Find the longest partial tag at the end of the text.
     * Returns the length of the partial match (0 if none).
     */
    public findLongestPartialAtEnd(text: string): number {
        let maxPartialLength = 0;

        // Try matching from each position toward the end
        for (let startIdx = 0; startIdx < text.length; startIdx++) {
            const partialLength = this.matchPartialFromPosition(text, startIdx);
            if (partialLength > 0 && startIdx + partialLength === text.length) {
                maxPartialLength = Math.max(maxPartialLength, partialLength);
            }
        }

        return maxPartialLength;
    }

    /**
     * Match a partial tag from a position, returns length of match.
     */
    private matchPartialFromPosition(text: string, startIdx: number): number {
        let node = this.root;
        let matchLength = 0;

        for (let i = startIdx; i < text.length; i++) {
            const char = text[i];
            if (!node.children.has(char)) {
                return matchLength;
            }
            node = node.children.get(char)!;
            matchLength++;
            if (node.isEndOfTag) {
                // This is a complete tag, not a partial
                return 0;
            }
        }

        // We matched up to the end of text without completing a tag
        return matchLength;
    }

    /**
     * Find similar tags using edit distance (Levenshtein).
     * Returns tags with edit distance <= maxDistance.
     */
    public findSimilarTags(input: string, maxDistance: number = 2): string[] {
        const similar: string[] = [];
        for (const tag of this.tags) {
            if (this.editDistance(input, tag) <= maxDistance) {
                similar.push(tag);
            }
        }
        return similar;
    }

    /**
     * Calculate Levenshtein edit distance between two strings.
     */
    private editDistance(a: string, b: string): number {
        const matrix: number[][] = [];

        for (let i = 0; i <= b.length; i++) {
            matrix[i] = [i];
        }

        for (let j = 0; j <= a.length; j++) {
            matrix[0][j] = j;
        }

        for (let i = 1; i <= b.length; i++) {
            for (let j = 1; j <= a.length; j++) {
                if (b[i - 1] === a[j - 1]) {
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
}

interface TrieNode {
    children: Map<string, TrieNode>;
    isEndOfTag: boolean;
    tag?: string;
}
