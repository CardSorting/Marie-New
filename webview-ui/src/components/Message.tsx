import { useState, useMemo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { MarieMascot, UserIcon, CopyIcon, CheckIcon } from '../plumbing/ui/Icons'
import { CodeBlock } from './CodeBlock'
import { ThinkingIndicator } from './ThinkingIndicator'
import { DiffViewer } from './DiffViewer'

interface MessageProps {
    role: 'user' | 'marie'
    text?: string
    variant?: 'default' | 'thinking' | 'tool-call'
    timestamp?: string
    toolName?: string
    toolInput?: any
    diff?: { old: string, new: string }
    hideMetadata?: boolean
}

/**
 * Robustly parses a partial JSON string to extract specific fields.
 * Handles open strings, escapes, and incomplete structures.
 */
function parsePartialJson(input: string, keyToExtract: string): string | null {
    let i = 0;
    let state: 'WAITING_KEY' | 'IN_KEY' | 'WAITING_COLON' | 'WAITING_VALUE' | 'IN_STRING_VALUE' = 'WAITING_KEY';
    let currentKey = '';
    let currentValue = '';

    while (i < input.length) {
        const char = input[i];

        if (state === 'WAITING_KEY') {
            if (char === '"') {
                state = 'IN_KEY';
                currentKey = '';
            }
        } else if (state === 'IN_KEY') {
            if (char === '"') {
                state = 'WAITING_COLON';
            } else {
                currentKey += char;
            }
        } else if (state === 'WAITING_COLON') {
            if (char === ':') {
                state = 'WAITING_VALUE';
            }
        } else if (state === 'WAITING_VALUE') {
            if (char === '"') {
                if (currentKey === keyToExtract) {
                    state = 'IN_STRING_VALUE';
                    currentValue = ''; // Start capturing
                } else {
                    // Skip this string value
                    let j = i + 1;
                    while (j < input.length) {
                        if (input[j] === '"' && input[j - 1] !== '\\') break;
                        j++;
                    }
                    i = j; // Advance
                    state = 'WAITING_KEY'; // Reset to look for next key
                }
            } else if (char === '{' || char === '[') {
                // Skip nested objects/arrays if we are strictly looking for a string field at top level
                // Simple skip logic (counting braces) could go here if needed
                state = 'WAITING_KEY';
            } else if (/\s/.test(char)) {
                // whitespace, ignore
            } else if (char === ',' || char === '}') {
                state = 'WAITING_KEY';
            }
        } else if (state === 'IN_STRING_VALUE') {
            if (char === '"' && input[i - 1] !== '\\') {
                // End of value
                return currentValue;
            }
            // Handle escapes
            if (char === '\\' && input[i + 1] === '"') {
                currentValue += '"';
                i++; // Skip quote
            } else if (char === '\\' && input[i + 1] === 'n') {
                currentValue += '\n';
                i++;
            } else if (char === '\\' && input[i + 1] === '\\') {
                currentValue += '\\';
                i++;
            } else {
                if (char !== '\\') currentValue += char;
                // Keep newlines literal if they appear in the stream
            }
        }
        i++;
    }

    // If we end while still IN_STRING_VALUE, return what we have (partial stream)
    if (state === 'IN_STRING_VALUE') {
        return currentValue;
    }

    return null;
}

function extractCodeFromInput(toolName: string, input: any): { code: string, language: string, fileName?: string } | null {
    if (!input) return null;
    const isString = typeof input === 'string';

    let code = "";
    let fileName = "";

    if (!isString) {
        // Already parsed object
        fileName = input.path || "";
        if (toolName === 'write_file' || toolName === 'write_to_file') code = input.content;
        else if (toolName === 'replace_in_file') code = input.replace;
    } else {
        // Streaming string - use robust parser
        const pathVal = parsePartialJson(input, 'path');
        if (pathVal) fileName = pathVal;

        if (toolName === 'write_file' || toolName === 'write_to_file') {
            // Try robust parser first
            const contentVal = parsePartialJson(input, 'content');
            if (contentVal !== null) {
                code = contentVal;
            } else {
                // Fallback to regex if specific parser fails or structure is very weird
                const regex = /"content"\s*:\s*"((?:[^"\\]|\\.)*)/s;
                const match = input.match(regex);
                if (match) code = match[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
            }
        } else if (toolName === 'replace_in_file') {
            const replaceVal = parsePartialJson(input, 'replace');
            if (replaceVal !== null) {
                code = replaceVal;
            }
        }
    }

    if (!code && !fileName) return null;

    // Infer language
    let language = 'text';
    if (fileName) {
        if (fileName.endsWith('.ts') || fileName.endsWith('.tsx')) language = 'typescript';
        else if (fileName.endsWith('.js') || fileName.endsWith('.jsx')) language = 'javascript';
        else if (fileName.endsWith('.py')) language = 'python';
        else if (fileName.endsWith('.html')) language = 'html';
        else if (fileName.endsWith('.css')) language = 'css';
        else if (fileName.endsWith('.md')) language = 'markdown';
        else if (fileName.endsWith('.json')) language = 'json';
    }

    return { code, language, fileName };
}

export function Message({ role, text, variant = 'default', timestamp, toolName, toolInput, diff, hideMetadata }: MessageProps) {
    const senderName = role === 'marie' ? 'Marie' : 'You';
    const [copied, setCopied] = useState(false);

    const handleCopy = async () => {
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            console.error('Failed to copy!', err);
        }
    };

    const toolPreview = useMemo(() => {
        if (variant !== 'tool-call' || !toolName) return null;
        if (['write_file', 'replace_in_file', 'write_to_file'].includes(toolName)) {
            return extractCodeFromInput(toolName, toolInput);
        }
        return null;
    }, [toolName, toolInput, variant]);

    return (
        <div className={`message-row ${role} ${hideMetadata ? 'consecutive' : ''}`}>
            {!hideMetadata && (
                <div className="avatar">
                    {role === 'marie' ? <MarieMascot /> : <UserIcon />}
                </div>
            )}
            {hideMetadata && <div className="avatar-ghost" />}
            <div className="message-content">
                {!hideMetadata && (
                    <div className={`message-meta ${role}`}>
                        <span className="sender-name">{senderName}</span>
                        {timestamp && <span className="timestamp">• {timestamp}</span>}
                        {text && variant !== 'tool-call' && (
                            <button
                                className={`message-copy-button ${copied ? 'copied' : ''}`}
                                onClick={handleCopy}
                                title="Copy message"
                            >
                                {copied ? <CheckIcon width={12} height={12} /> : <CopyIcon width={12} height={12} />}
                            </button>
                        )}
                    </div>
                )}
                <div className={`message-bubble ${role} ${variant === 'thinking' ? 'thinking-bubble' : ''} ${variant === 'tool-call' ? 'tool-call-bubble' : ''}`}>
                    {variant === 'thinking' ? (
                        <ThinkingIndicator />
                    ) : variant === 'tool-call' ? (
                        <div className="tool-call-card">
                            <div className="tool-header">
                                <span className="tool-icon">🔧</span>
                                <span className="tool-name">
                                    {toolName === 'write_file' && toolPreview?.fileName
                                        ? `Writing to ${toolPreview.fileName}`
                                        : toolName === 'replace_in_file'
                                            ? `Modifying ${toolPreview?.fileName || ''}`
                                            : `Executing: ${toolName}`}
                                </span>
                            </div>

                            {/* File Operation Preview (Smart) */}
                            {toolPreview && toolPreview.code && (
                                <div className="tool-input-preview">
                                    <CodeBlock
                                        language={toolPreview.language}
                                        value={toolPreview.code + (typeof toolInput === 'string' ? '▌' : '')}
                                    />
                                </div>
                            )}

                            {/* Standard Input View (Fallback for other tools) */}
                            {toolName && !toolPreview && !['write_file', 'replace_in_file', 'write_to_file'].includes(toolName) && (
                                <div className="tool-input">
                                    <CodeBlock language="json" value={typeof toolInput === 'string' ? toolInput : JSON.stringify(toolInput, null, 2)} />
                                </div>
                            )}

                            {diff && (
                                <div className="tool-diff">
                                    <DiffViewer
                                        oldCode={diff.old}
                                        newCode={diff.new}
                                        language="typescript" // Default or infer from potential file name context
                                        fileName={toolName === 'write_file' || toolName === 'replace_in_file' ? toolPreview?.fileName : undefined}
                                        isStreaming={typeof toolInput === 'string'}
                                    />
                                </div>
                            )}
                        </div>
                    ) : (
                        <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                                code({ node, inline, className, children, ...props }: any) {
                                    const match = /language-(\w+)/.exec(className || '')
                                    return !inline && match ? (
                                        <CodeBlock
                                            language={match[1]}
                                            value={String(children).replace(/\n$/, '')}
                                        />
                                    ) : (
                                        <code className={className} {...props}>
                                            {children}
                                        </code>
                                    )
                                },
                                a({ node, children, href, ...props }: any) {
                                    const isFileLink = href?.startsWith('/') || href?.includes('.');
                                    const handleLinkClick = (e: React.MouseEvent) => {
                                        if (isFileLink) {
                                            e.preventDefault();
                                            vscode.postMessage({ type: 'openFile', value: href });
                                        }
                                    };
                                    return (
                                        <a
                                            href={href}
                                            onClick={handleLinkClick}
                                            className={isFileLink ? 'file-link' : ''}
                                            {...props}
                                        >
                                            {children}
                                        </a>
                                    );
                                },
                                table({ children }) {
                                    return <table className="markdown-table">{children}</table>
                                },
                                thead({ children }) {
                                    return <thead className="markdown-thead">{children}</thead>
                                },
                                tbody({ children }) {
                                    return <tbody className="markdown-tbody">{children}</tbody>
                                },
                                tr({ children }) {
                                    return <tr className="markdown-tr">{children}</tr>
                                },
                                th({ children }) {
                                    return <th className="markdown-th">{children}</th>
                                },
                                td({ children }) {
                                    return <td className="markdown-td">{children}</td>
                                }
                            }}
                        >
                            {text || ''}
                        </ReactMarkdown>
                    )}
                </div>
            </div>
        </div>
    )
}
