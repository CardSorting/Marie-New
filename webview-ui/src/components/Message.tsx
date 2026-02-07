import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { SparkleIcon, UserIcon, CopyIcon, CheckIcon } from '../plumbing/ui/Icons'
import { CodeBlock } from './CodeBlock'
import { ThinkingIndicator } from './ThinkingIndicator'

interface MessageProps {
    role: 'user' | 'marie'
    text?: string
    variant?: 'default' | 'thinking'
    timestamp?: string
}

export function Message({ role, text, variant = 'default', timestamp }: MessageProps) {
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

    return (
        <div className={`message-row ${role}`}>
            <div className="avatar">
                {role === 'marie' ? <SparkleIcon /> : <UserIcon />}
            </div>
            <div className="message-content">
                <div className={`message-meta ${role}`}>
                    <span className="sender-name">{senderName}</span>
                    {timestamp && <span className="timestamp">• {timestamp}</span>}
                    {text && (
                        <button
                            className={`message-copy-button ${copied ? 'copied' : ''}`}
                            onClick={handleCopy}
                            title="Copy message"
                        >
                            {copied ? <CheckIcon width={12} height={12} /> : <CopyIcon width={12} height={12} />}
                        </button>
                    )}
                </div>
                <div className={`message-bubble ${role} ${variant === 'thinking' ? 'thinking-bubble' : ''}`}>
                    {variant === 'thinking' ? (
                        <ThinkingIndicator />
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
