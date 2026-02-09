import { useState } from 'react';
import { CodeBlock } from './CodeBlock';
import { CheckIcon, CrossIcon } from '../plumbing/ui/Icons';
import './ApprovalRequest.css';

interface ApprovalRequestProps {
    requestId: string;
    toolName: string;
    toolInput: any;
    onRespond: (requestId: string, approved: boolean) => void;
}

export function ApprovalRequest({ requestId, toolName, toolInput, onRespond }: ApprovalRequestProps) {
    const [responded, setResponded] = useState<'approved' | 'denied' | null>(null);

    const handleApprove = () => {
        setResponded('approved');
        onRespond(requestId, true);
    };

    const handleDeny = () => {
        setResponded('denied');
        onRespond(requestId, false);
    };

    const renderInputPreview = () => {
        if (toolName === 'write_file' || toolName === 'replace_in_file') {
            const path = toolInput.path || 'Unknown file';
            return (
                <div className="approval-file-preview">
                    <span className="file-icon">📄</span>
                    <div className="file-path" title={path}>{path}</div>
                </div>
            );
        }
        return (
            <div className="approval-json-preview">
                <CodeBlock language="json" value={JSON.stringify(toolInput, null, 2)} />
            </div>
        );
    };

    if (responded) {
        return (
            <div className={`approval-result ${responded}`}>
                {responded === 'approved' ? (
                    <><CheckIcon /> Approved {toolName}</>
                ) : (
                    <><CrossIcon /> Denied {toolName}</>
                )}
            </div>
        );
    }

    return (
        <div className="approval-request-card">
            <div className="approval-header">
                <span className="approval-icon">⚡</span>
                <span className="approval-title">Approval Required</span>
            </div>
            <div className="approval-body">
                <p>Marie wants to execute <strong>{toolName}</strong>:</p>
                {renderInputPreview()}
            </div>
            <div className="approval-actions">
                <button className="deny-btn" onClick={handleDeny}>
                    Deny
                </button>
                <button className="approve-btn" onClick={handleApprove}>
                    Approve
                </button>
            </div>
        </div>
    );
}
