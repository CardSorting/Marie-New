import { useState, useMemo } from 'react';
import { CodeBlock } from './CodeBlock';
import { CheckIcon, CrossIcon } from '../plumbing/ui/Icons';
import { ShieldAlert, Sparkles, Files, Terminal, Search, Zap } from 'lucide-react';
import './ApprovalRequest.css';

interface ApprovalRequestProps {
    requestId: string;
    toolName: string;
    toolInput: any;
    reasoning?: string;
    activeObjective?: string;
    onRespond: (requestId: string, approved: boolean) => void;
}

export function ApprovalRequest({ requestId, toolName, toolInput, reasoning, activeObjective, onRespond }: ApprovalRequestProps) {
    const [responded, setResponded] = useState<'approved' | 'denied' | null>(null);

    const handleApprove = () => {
        setResponded('approved');
        onRespond(requestId, true);
    };

    const handleDeny = () => {
        setResponded('denied');
        onRespond(requestId, false);
    };

    const toolMeta = useMemo(() => {
        const isFile = ['write_file', 'replace_in_file', 'read_file', 'delete_file'].includes(toolName);
        const isTerminal = ['run_command', 'execute_shell'].includes(toolName);
        const isSearch = ['search_web', 'codebase_search'].includes(toolName);

        return {
            icon: isFile ? <Files size={14} /> : isTerminal ? <Terminal size={14} /> : isSearch ? <Search size={14} /> : <Zap size={14} />,
            color: isFile ? '#a78bfa' : isTerminal ? '#f472b6' : isSearch ? '#60a5fa' : '#fbbf24',
            label: toolName.replace(/_/g, ' ').toUpperCase(),
            isHighRisk: isTerminal || toolName === 'delete_file'
        };
    }, [toolName]);

    const renderInputPreview = () => {
        if (toolName === 'write_file' || toolName === 'replace_in_file' || toolName === 'delete_file') {
            const path = toolInput.path || toolInput.targetFile || 'Unknown file';
            return (
                <div className="approval-file-preview">
                    <span className="file-icon">📄</span>
                    <div className="file-path-container">
                        <div className="file-path" title={path}>{path}</div>
                        {toolInput.explanation && <div className="file-op-hint">{toolInput.explanation}</div>}
                    </div>
                </div>
            );
        }
        return (
            <div className="approval-json-preview">
                <CodeBlock language="json" value={typeof toolInput === 'string' ? toolInput : JSON.stringify(toolInput, null, 2)} />
            </div>
        );
    };

    if (responded) {
        return (
            <div className={`approval-result-card ${responded}`}>
                <div className="result-glow" />
                {responded === 'approved' ? (
                    <><CheckIcon /> Action Approved</>
                ) : (
                    <><CrossIcon /> Action Denied</>
                )}
            </div>
        );
    }

    return (
        <div className={`approval-request-card ${toolMeta.isHighRisk ? 'high-risk' : ''}`}>
            <div className="approval-scanning-line" />

            <div className="approval-header">
                <div className="header-left">
                    <span className="approval-icon-wrapper" style={{ color: toolMeta.color }}>
                        {toolMeta.icon}
                    </span>
                    <span className="approval-title">Permission Request</span>
                </div>
                {toolMeta.isHighRisk && (
                    <div className="risk-badge">
                        <ShieldAlert size={10} />
                        High Risk
                    </div>
                )}
            </div>

            <div className="approval-content">
                <section className="approval-section">
                    <div className="section-header">
                        < Zap size={12} />
                        <span>Proposed Action</span>
                    </div>
                    <div className="action-summary">
                        Marie wants to use <span className="tool-pill" style={{ borderColor: `${toolMeta.color}44`, color: toolMeta.color }}>{toolName}</span>
                    </div>
                    {renderInputPreview()}
                </section>

                {(reasoning || activeObjective) && (
                    <section className="approval-section intent-section">
                        <div className="section-header">
                            <Sparkles size={12} />
                            <span>Marie's Intent</span>
                        </div>
                        {activeObjective && <div className="objective-label">Objective: {activeObjective}</div>}
                        {reasoning && <div className="reasoning-bubble">{reasoning}</div>}
                    </section>
                )}
            </div>

            <div className="approval-footer">
                <button className="deny-btn" onClick={handleDeny}>
                    <CrossIcon />
                    Dismiss
                </button>
                <button className="approve-btn" onClick={handleApprove}>
                    <div className="btn-shine" />
                    <CheckIcon />
                    Allow Action
                </button>
            </div>
        </div>
    );
}
