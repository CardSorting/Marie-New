import { memo, useMemo, useCallback, useState, useRef, useEffect, lazy, Suspense } from 'react';

// ─────────────────────────────────────────────────────────────────────────────
// Lazy load syntax highlighter for better initial bundle size
// ─────────────────────────────────────────────────────────────────────────────

const SyntaxHighlighter = lazy(() =>
    import('react-syntax-highlighter').then(mod => ({ default: mod.Prism }))
);

// Dynamically import the theme
let cachedStyle: Record<string, React.CSSProperties> | null = null;
const getStyle = async () => {
    if (!cachedStyle) {
        const { vscDarkPlus } = await import('react-syntax-highlighter/dist/esm/styles/prism');
        cachedStyle = vscDarkPlus;
    }
    return cachedStyle;
};

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

type DiffLineType = 'same' | 'added' | 'removed';

interface DiffLine {
    readonly type: DiffLineType;
    readonly content: string;
    readonly oldLineNumber?: number;
    readonly newLineNumber?: number;
    readonly hash?: number; // For efficient comparison
}

interface DiffHunk {
    readonly startOld: number;
    readonly startNew: number;
    readonly lines: readonly DiffLine[];
}

interface DiffViewerProps {
    oldCode: string;
    newCode: string;
    language?: string;
    fileName?: string;
    /** Whether the diff is currently being streamed */
    isStreaming?: boolean;
    /** Show unified or split view */
    viewMode?: 'unified' | 'split';
    /** Collapse unchanged regions with this many context lines */
    contextLines?: number;
    /** Enable virtual scrolling for large diffs */
    enableVirtualization?: boolean;
    /** Callback when diff computation completes */
    onDiffComputed?: (stats: DiffStats) => void;
}

interface DiffStats {
    added: number;
    removed: number;
    same: number;
    total: number;
    hunks: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants & Configuration
// ─────────────────────────────────────────────────────────────────────────────

const EMPTY_DIFF: DiffLine[] = [];
const MAX_DIFF_SIZE = 10000;
const VIRTUALIZATION_THRESHOLD = 200;
const DEFAULT_CONTEXT_LINES = 3;
const LINE_HEIGHT_PX = 22;
const OVERSCAN_COUNT = 5;

// Pre-computed style objects - frozen for immutability
const HIGHLIGHTER_CUSTOM_STYLE = Object.freeze({
    margin: 0,
    padding: 0,
    background: 'transparent',
    display: 'inline'
} as const);

const HIGHLIGHTER_CODE_TAG_PROPS = Object.freeze({
    style: { fontFamily: 'inherit' }
} as const);

// ─────────────────────────────────────────────────────────────────────────────
// Utility Functions
// ─────────────────────────────────────────────────────────────────────────────

/** Fast string hash for efficient comparison */
function hashString(str: string): number {
    let hash = 5381;
    for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) + hash) ^ str.charCodeAt(i);
    }
    return hash >>> 0;
}


// ─────────────────────────────────────────────────────────────────────────────
// Myers Diff Algorithm - Highly Optimized
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Computes a minimal diff between two strings using an optimized Myers algorithm.
 * Features: hash-based comparison, common prefix/suffix trimming, early termination.
 */
function computeDiff(oldText: string, newText: string): DiffLine[] {
    // Fast path: exact match
    if (oldText === newText) {
        if (oldText === '') return EMPTY_DIFF;
        return oldText.split('\n').map((content, i) => ({
            type: 'same' as const,
            content,
            oldLineNumber: i + 1,
            newLineNumber: i + 1,
            hash: hashString(content)
        }));
    }

    // Fast path: one side is empty
    if (oldText === '') {
        return newText.split('\n').map((content, i) => ({
            type: 'added' as const,
            content,
            newLineNumber: i + 1,
            hash: hashString(content)
        }));
    }

    if (newText === '') {
        return oldText.split('\n').map((content, i) => ({
            type: 'removed' as const,
            content,
            oldLineNumber: i + 1,
            hash: hashString(content)
        }));
    }

    const oldLines = oldText.split('\n');
    const newLines = newText.split('\n');

    // Guard against extremely large diffs
    if (oldLines.length + newLines.length > MAX_DIFF_SIZE) {
        return computeSimplifiedDiff(oldLines, newLines);
    }

    // Create hash maps for faster comparison
    const oldHashes = oldLines.map(hashString);
    const newHashes = newLines.map(hashString);

    // Optimization: trim common prefix and suffix using hashes
    const {
        prefixLines,
        suffixLines,
        trimmedOldStart,
        trimmedOldEnd,
        trimmedNewStart,
        trimmedNewEnd
    } = trimCommonLinesOptimized(oldLines, newLines, oldHashes, newHashes);

    const trimmedOld = oldLines.slice(trimmedOldStart, trimmedOldEnd);
    const trimmedNew = newLines.slice(trimmedNewStart, trimmedNewEnd);
    const trimmedOldHashes = oldHashes.slice(trimmedOldStart, trimmedOldEnd);
    const trimmedNewHashes = newHashes.slice(trimmedNewStart, trimmedNewEnd);

    // If everything matched, return immediately
    if (trimmedOld.length === 0 && trimmedNew.length === 0) {
        return [...prefixLines, ...suffixLines];
    }

    // Compute diff only on the trimmed middle section
    const middleDiff = computeMyersDiffOptimized(
        trimmedOld,
        trimmedNew,
        trimmedOldHashes,
        trimmedNewHashes,
        trimmedOldStart
    );

    return [...prefixLines, ...middleDiff, ...suffixLines];
}

/**
 * Optimized trimming using pre-computed hashes.
 */
function trimCommonLinesOptimized(
    oldLines: string[],
    newLines: string[],
    oldHashes: number[],
    newHashes: number[]
) {
    let prefixLength = 0;
    const minLen = Math.min(oldLines.length, newLines.length);

    // Find common prefix using hash comparison first
    while (prefixLength < minLen && oldHashes[prefixLength] === newHashes[prefixLength]) {
        // Verify actual string match (hash collision check)
        if (oldLines[prefixLength] !== newLines[prefixLength]) break;
        prefixLength++;
    }

    // Find common suffix
    let suffixLength = 0;
    while (
        suffixLength < minLen - prefixLength &&
        oldHashes[oldLines.length - 1 - suffixLength] === newHashes[newLines.length - 1 - suffixLength]
    ) {
        if (oldLines[oldLines.length - 1 - suffixLength] !== newLines[newLines.length - 1 - suffixLength]) break;
        suffixLength++;
    }

    const prefixLines: DiffLine[] = [];
    for (let i = 0; i < prefixLength; i++) {
        prefixLines.push({
            type: 'same',
            content: oldLines[i],
            oldLineNumber: i + 1,
            newLineNumber: i + 1,
            hash: oldHashes[i]
        });
    }

    const suffixLines: DiffLine[] = [];
    const oldSuffixStart = oldLines.length - suffixLength;
    const newSuffixStart = newLines.length - suffixLength;
    for (let i = 0; i < suffixLength; i++) {
        suffixLines.push({
            type: 'same',
            content: oldLines[oldSuffixStart + i],
            oldLineNumber: oldSuffixStart + i + 1,
            newLineNumber: newSuffixStart + i + 1,
            hash: oldHashes[oldSuffixStart + i]
        });
    }

    return {
        prefixLines,
        suffixLines,
        trimmedOldStart: prefixLength,
        trimmedOldEnd: oldLines.length - suffixLength,
        trimmedNewStart: prefixLength,
        trimmedNewEnd: newLines.length - suffixLength
    };
}

/**
 * Simplified diff for extremely large inputs.
 */
function computeSimplifiedDiff(oldLines: string[], newLines: string[]): DiffLine[] {
    const result: DiffLine[] = new Array(oldLines.length + newLines.length);
    let idx = 0;

    for (let i = 0; i < oldLines.length; i++) {
        result[idx++] = {
            type: 'removed',
            content: oldLines[i],
            oldLineNumber: i + 1,
            hash: hashString(oldLines[i])
        };
    }
    for (let i = 0; i < newLines.length; i++) {
        result[idx++] = {
            type: 'added',
            content: newLines[i],
            newLineNumber: i + 1,
            hash: hashString(newLines[i])
        };
    }
    return result;
}

/**
 * Optimized Myers diff with hash-based snake extension.
 */
function computeMyersDiffOptimized(
    oldLines: string[],
    newLines: string[],
    oldHashes: number[],
    newHashes: number[],
    prefixOffset: number
): DiffLine[] {
    const N = oldLines.length;
    const M = newLines.length;

    if (N === 0) {
        return newLines.map((content, i) => ({
            type: 'added' as const,
            content,
            newLineNumber: prefixOffset + i + 1,
            hash: newHashes[i]
        }));
    }

    if (M === 0) {
        return oldLines.map((content, i) => ({
            type: 'removed' as const,
            content,
            oldLineNumber: prefixOffset + i + 1,
            hash: oldHashes[i]
        }));
    }

    const MAX = N + M;
    const vSize = 2 * MAX + 1;

    // Reuse typed array buffer if possible
    const v = new Int32Array(vSize);
    v[1 + MAX] = 0;

    const trace: Int32Array[] = [];

    for (let d = 0; d <= MAX; d++) {
        trace.push(v.slice()); // Use slice for faster copying

        for (let k = -d; k <= d; k += 2) {
            const kOffset = k + MAX;
            let x: number;

            if (k === -d || (k !== d && v[kOffset - 1] < v[kOffset + 1])) {
                x = v[kOffset + 1];
            } else {
                x = v[kOffset - 1] + 1;
            }

            let y = x - k;

            // Snake: extend diagonal using hash comparison first
            while (x < N && y < M && oldHashes[x] === newHashes[y] && oldLines[x] === newLines[y]) {
                x++;
                y++;
            }

            v[kOffset] = x;

            if (x >= N && y >= M) {
                return backtrackMyersOptimized(trace, oldLines, newLines, oldHashes, prefixOffset);
            }
        }
    }

    return computeSimplifiedDiff(oldLines, newLines).map(line => ({
        ...line,
        oldLineNumber: line.oldLineNumber ? line.oldLineNumber + prefixOffset : undefined,
        newLineNumber: line.newLineNumber ? line.newLineNumber + prefixOffset : undefined
    }));
}

/**
 * Optimized backtracking with pre-allocated result array.
 */
function backtrackMyersOptimized(
    trace: Int32Array[],
    oldLines: string[],
    newLines: string[],
    oldHashes: number[],
    prefixOffset: number
): DiffLine[] {
    // Pre-allocate with estimated size
    const diff: DiffLine[] = [];
    let x = oldLines.length;
    let y = newLines.length;
    const MAX = oldLines.length + newLines.length;

    for (let d = trace.length - 1; d > 0; d--) {
        const k = x - y;
        const kOffset = k + MAX;

        // Undo diagonal
        while (x > 0 && y > 0 && oldLines[x - 1] === newLines[y - 1]) {
            x--;
            y--;
            diff.push({
                type: 'same',
                content: oldLines[x],
                oldLineNumber: prefixOffset + x + 1,
                newLineNumber: prefixOffset + y + 1,
                hash: oldHashes[x]
            });
        }

        if (d === 0) break;

        const prevV = trace[d - 1];
        const cameFromInsert = (k === -d) || (k !== d && prevV[kOffset - 1] < prevV[kOffset + 1]);

        if (cameFromInsert) {
            y--;
            diff.push({
                type: 'added',
                content: newLines[y],
                newLineNumber: prefixOffset + y + 1,
                hash: hashString(newLines[y])
            });
        } else {
            x--;
            diff.push({
                type: 'removed',
                content: oldLines[x],
                oldLineNumber: prefixOffset + x + 1,
                hash: oldHashes[x]
            });
        }
    }

    // Handle remaining
    while (x > 0 && y > 0 && oldLines[x - 1] === newLines[y - 1]) {
        x--;
        y--;
        diff.push({
            type: 'same',
            content: oldLines[x],
            oldLineNumber: prefixOffset + x + 1,
            newLineNumber: prefixOffset + y + 1,
            hash: oldHashes[x]
        });
    }

    diff.reverse();
    return diff;
}

// ─────────────────────────────────────────────────────────────────────────────
// Hunk Collapsing - Collapse unchanged regions
// ─────────────────────────────────────────────────────────────────────────────

interface CollapsedRegion {
    type: 'collapsed';
    lineCount: number;
    startOld: number;
    startNew: number;
}

type DisplayLine = DiffLine | CollapsedRegion;

function isCollapsedRegion(line: DisplayLine): line is CollapsedRegion {
    return 'type' in line && line.type === 'collapsed';
}

function collapseUnchangedRegions(
    lines: DiffLine[],
    contextLines: number
): DisplayLine[] {
    if (contextLines <= 0 || lines.length < contextLines * 3) {
        return lines;
    }

    const result: DisplayLine[] = [];
    let unchangedStart = -1;
    let unchangedCount = 0;

    const flushUnchanged = (endIndex: number) => {
        if (unchangedCount > contextLines * 2 + 1) {
            // Add leading context
            for (let i = 0; i < contextLines; i++) {
                result.push(lines[unchangedStart + i]);
            }

            // Add collapsed region
            const collapsedCount = unchangedCount - contextLines * 2;
            result.push({
                type: 'collapsed',
                lineCount: collapsedCount,
                startOld: lines[unchangedStart + contextLines].oldLineNumber ?? 0,
                startNew: lines[unchangedStart + contextLines].newLineNumber ?? 0
            });

            // Add trailing context
            for (let i = unchangedCount - contextLines; i < unchangedCount; i++) {
                result.push(lines[unchangedStart + i]);
            }
        } else {
            // Not enough to collapse, add all
            for (let i = unchangedStart; i < endIndex; i++) {
                result.push(lines[i]);
            }
        }
    };

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        if (line.type === 'same') {
            if (unchangedStart === -1) {
                unchangedStart = i;
            }
            unchangedCount++;
        } else {
            if (unchangedStart !== -1) {
                flushUnchanged(i);
                unchangedStart = -1;
                unchangedCount = 0;
            }
            result.push(line);
        }
    }

    // Handle trailing unchanged
    if (unchangedStart !== -1) {
        flushUnchanged(lines.length);
    }

    return result;
}

// ─────────────────────────────────────────────────────────────────────────────
// Virtual Scrolling Hook
// ─────────────────────────────────────────────────────────────────────────────

interface VirtualScrollState {
    startIndex: number;
    endIndex: number;
    offsetTop: number;
    totalHeight: number;
}

function useVirtualScroll(
    containerRef: React.RefObject<HTMLDivElement | null>,
    itemCount: number,
    itemHeight: number,
    overscan: number = OVERSCAN_COUNT
): VirtualScrollState {
    const [state, setState] = useState<VirtualScrollState>({
        startIndex: 0,
        endIndex: Math.min(50, itemCount),
        offsetTop: 0,
        totalHeight: itemCount * itemHeight
    });

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const handleScroll = () => {
            const scrollTop = container.scrollTop;
            const viewportHeight = container.clientHeight;

            const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
            const visibleCount = Math.ceil(viewportHeight / itemHeight);
            const endIndex = Math.min(itemCount, startIndex + visibleCount + overscan * 2);

            setState({
                startIndex,
                endIndex,
                offsetTop: startIndex * itemHeight,
                totalHeight: itemCount * itemHeight
            });
        };

        container.addEventListener('scroll', handleScroll, { passive: true });
        handleScroll(); // Initial calculation

        return () => container.removeEventListener('scroll', handleScroll);
    }, [containerRef, itemCount, itemHeight, overscan]);

    return state;
}

// ─────────────────────────────────────────────────────────────────────────────
// Lightweight Code Display (No syntax highlighting for performance)
// ─────────────────────────────────────────────────────────────────────────────

const LightweightCode = memo(function LightweightCode({ content }: { content: string }) {
    return <code className="diff-code-plain">{content || ' '}</code>;
});

// ─────────────────────────────────────────────────────────────────────────────
// Syntax Highlighted Code (Lazy loaded)
// ─────────────────────────────────────────────────────────────────────────────

interface HighlightedCodeProps {
    content: string;
    language: string;
}

const HighlightedCode = memo(function HighlightedCode({ content, language }: HighlightedCodeProps) {
    const [style, setStyle] = useState<Record<string, React.CSSProperties> | null>(null);

    useEffect(() => {
        getStyle().then(setStyle);
    }, []);

    if (!style) {
        return <LightweightCode content={content} />;
    }

    return (
        <Suspense fallback={<LightweightCode content={content} />}>
            <SyntaxHighlighter
                language={language}
                style={style}
                customStyle={HIGHLIGHTER_CUSTOM_STYLE}
                codeTagProps={HIGHLIGHTER_CODE_TAG_PROPS}
                PreTag="span"
            >
                {content || ' '}
            </SyntaxHighlighter>
        </Suspense>
    );
});

// ─────────────────────────────────────────────────────────────────────────────
// Diff Line Row Component
// ─────────────────────────────────────────────────────────────────────────────

interface DiffLineRowProps {
    line: DiffLine;
    language: string;
    useSyntaxHighlighting: boolean;
    isStreaming?: boolean;
}

const DiffLineRow = memo(function DiffLineRow({
    line,
    language,
    useSyntaxHighlighting,
    isStreaming
}: DiffLineRowProps) {
    const markerChar = line.type === 'added' ? '+' : line.type === 'removed' ? '-' : null;

    // Apply pulse animation to added lines during streaming
    const rowClass = [
        'diff-row',
        `diff-row--${line.type}`,
        isStreaming && line.type === 'added' ? 'diff-row--new-pulse' : ''
    ].filter(Boolean).join(' ');

    return (
        <tr className={rowClass} data-type={line.type}>
            <td className="diff-gutter diff-gutter--old">{line.oldLineNumber ?? ''}</td>
            <td className="diff-gutter diff-gutter--new">{line.newLineNumber ?? ''}</td>
            <td className="diff-marker" aria-label={line.type}>{markerChar}</td>
            <td className="diff-code">
                {useSyntaxHighlighting ? (
                    <HighlightedCode content={line.content} language={language} />
                ) : (
                    <LightweightCode content={line.content} />
                )}
            </td>
        </tr>
    );
}, (prevProps, nextProps) => {
    // Custom comparison for better memoization
    return (
        prevProps.line.hash === nextProps.line.hash &&
        prevProps.line.type === nextProps.line.type &&
        prevProps.language === nextProps.language &&
        prevProps.useSyntaxHighlighting === nextProps.useSyntaxHighlighting
    );
});

// ─────────────────────────────────────────────────────────────────────────────
// Collapsed Region Row
// ─────────────────────────────────────────────────────────────────────────────

interface CollapsedRowProps {
    region: CollapsedRegion;
    onExpand: () => void;
}

const CollapsedRow = memo(function CollapsedRow({ region, onExpand }: CollapsedRowProps) {
    return (
        <tr className="diff-row diff-row--collapsed">
            <td colSpan={4} className="diff-collapsed-cell">
                <button
                    className="diff-expand-btn"
                    onClick={onExpand}
                    aria-label={`Expand ${region.lineCount} hidden lines`}
                >
                    <span className="diff-expand-icon">⋯</span>
                    <span className="diff-expand-text">
                        {region.lineCount} unchanged line{region.lineCount !== 1 ? 's' : ''}
                    </span>
                </button>
            </td>
        </tr>
    );
});

// ─────────────────────────────────────────────────────────────────────────────
// Main DiffViewer Component
// ─────────────────────────────────────────────────────────────────────────────

export const DiffViewer = memo(function DiffViewer({
    oldCode,
    newCode,
    language = 'typescript',
    fileName,
    viewMode = 'unified',
    contextLines = DEFAULT_CONTEXT_LINES,
    enableVirtualization = true,
    isStreaming = false,
    onDiffComputed
}: DiffViewerProps) {
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const [expandedRegions, setExpandedRegions] = useState<Set<number>>(new Set());

    // Memoize the diff computation
    const diffLines = useMemo(
        () => computeDiff(oldCode, newCode),
        [oldCode, newCode]
    );

    // Compute statistics
    const stats = useMemo<DiffStats>(() => {
        let added = 0, removed = 0, same = 0;
        for (const line of diffLines) {
            if (line.type === 'added') added++;
            else if (line.type === 'removed') removed++;
            else same++;
        }
        return { added, removed, same, total: diffLines.length, hunks: 1 };
    }, [diffLines]);

    // Notify parent of stats
    useEffect(() => {
        onDiffComputed?.(stats);
    }, [stats, onDiffComputed]);

    // Collapse unchanged regions
    const displayLines = useMemo(() => {
        const collapsed = collapseUnchangedRegions(diffLines, contextLines);
        // Apply expanded regions
        if (expandedRegions.size === 0) return collapsed;

        // Re-expand any collapsed regions that should be expanded
        return collapsed.flatMap((line, idx) => {
            if (isCollapsedRegion(line) && expandedRegions.has(idx)) {
                // Find and return the original lines
                const startOld = line.startOld;
                return diffLines.filter(l =>
                    l.type === 'same' &&
                    l.oldLineNumber !== undefined &&
                    l.oldLineNumber >= startOld &&
                    l.oldLineNumber < startOld + line.lineCount
                );
            }
            return [line];
        });
    }, [diffLines, contextLines, expandedRegions]);

    // Auto-scroll to changes during streaming
    useEffect(() => {
        if (isStreaming && scrollContainerRef.current) {
            const container = scrollContainerRef.current;
            const firstAddedLine = container.querySelector('.diff-row--added');
            if (firstAddedLine) {
                // Only scroll if it's a significant change or we were already near the bottom
                const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100;
                if (isNearBottom) {
                    firstAddedLine.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            }
        }
    }, [isStreaming, displayLines.length]);

    // Determine if we should use virtualization
    const shouldVirtualize = enableVirtualization && displayLines.length > VIRTUALIZATION_THRESHOLD;

    // Use syntax highlighting only for smaller diffs
    const useSyntaxHighlighting = diffLines.length < 500;

    // Virtual scroll state
    const virtualState = useVirtualScroll(
        scrollContainerRef,
        displayLines.length,
        LINE_HEIGHT_PX
    );

    // Get visible lines
    const visibleLines = shouldVirtualize
        ? displayLines.slice(virtualState.startIndex, virtualState.endIndex)
        : displayLines;

    // Handle expand collapsed region
    const handleExpand = useCallback((index: number) => {
        setExpandedRegions(prev => new Set([...prev, index]));
    }, []);

    // Stable key generator
    const getRowKey = useCallback((line: DisplayLine, idx: number) => {
        if (isCollapsedRegion(line)) {
            return `collapsed-${line.startOld}-${line.startNew}`;
        }
        return `${line.type}-${line.oldLineNumber ?? 'x'}-${line.newLineNumber ?? 'x'}-${idx}`;
    }, []);

    // Empty state
    if (diffLines.length === 0) {
        return (
            <div className="diff-viewer diff-viewer--empty" role="region" aria-label="Diff viewer">
                <div className="diff-empty-message">
                    <span className="diff-empty-icon">✓</span>
                    <span>No changes</span>
                </div>
            </div>
        );
    }

    return (
        <div
            className={`diff-viewer diff-viewer--${viewMode}`}
            role="region"
            aria-label={`Diff viewer: ${stats.added} additions, ${stats.removed} deletions`}
            data-lines={stats.total}
            data-added={stats.added}
            data-removed={stats.removed}
        >
            {/* Header */}
            {fileName && (
                <header className="diff-header">
                    <span className="diff-header__icon" aria-hidden="true">📝</span>
                    <span className="diff-header__filename">{fileName}</span>
                    <div className="diff-header__stats">
                        {isStreaming && (
                            <div className="diff-header__streaming-badge">
                                <span className="diff-header__streaming-dot" />
                                <span>Streaming</span>
                            </div>
                        )}
                        {stats.added > 0 && (
                            <span className="diff-stat diff-stat--added" aria-label={`${stats.added} additions`}>
                                +{stats.added}
                            </span>
                        )}
                        {stats.removed > 0 && (
                            <span className="diff-stat diff-stat--removed" aria-label={`${stats.removed} deletions`}>
                                −{stats.removed}
                            </span>
                        )}
                    </div>
                </header>
            )}

            {/* Scrollable content */}
            <div
                ref={scrollContainerRef}
                className="diff-scroll"
                tabIndex={0}
                role="table"
                aria-rowcount={displayLines.length}
            >
                {shouldVirtualize && (
                    <div
                        className="diff-virtual-spacer"
                        style={{ height: virtualState.totalHeight }}
                        aria-hidden="true"
                    />
                )}

                <table
                    className="diff-table"
                    style={shouldVirtualize ? {
                        position: 'absolute',
                        top: virtualState.offsetTop,
                        left: 0,
                        right: 0
                    } : undefined}
                >
                    <colgroup>
                        <col className="diff-col--gutter-old" />
                        <col className="diff-col--gutter-new" />
                        <col className="diff-col--marker" />
                        <col className="diff-col--code" />
                    </colgroup>
                    <tbody>
                        {visibleLines.map((line, idx) => {
                            const absoluteIndex = shouldVirtualize
                                ? virtualState.startIndex + idx
                                : idx;

                            if (isCollapsedRegion(line)) {
                                return (
                                    <CollapsedRow
                                        key={getRowKey(line, absoluteIndex)}
                                        region={line}
                                        onExpand={() => handleExpand(absoluteIndex)}
                                    />
                                );
                            }

                            return (
                                <DiffLineRow
                                    key={getRowKey(line, absoluteIndex)}
                                    line={line}
                                    language={language}
                                    useSyntaxHighlighting={useSyntaxHighlighting}
                                    isStreaming={isStreaming}
                                />
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
});

// Default export
export default DiffViewer;

// Export types for consumers
export type { DiffLine, DiffStats, DiffViewerProps, DiffHunk };
