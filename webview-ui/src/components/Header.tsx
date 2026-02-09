import { ClockIcon, ChevronDownIcon, SparkleIcon } from '../plumbing/ui/Icons'
import type { Settings } from '../types';

interface HeaderProps {
    onNewChat: () => void;
    onOpenHistory: () => void;
    activeFile?: string;
    zone?: 'joyful' | 'infrastructure' | 'plumbing' | null;
    currentSessionTitle?: string | null;
    settings: Settings;
    availableModels: { id: string, name: string }[];
    onOpenSettings?: () => void;
}

export function Header({ onNewChat, onOpenHistory, activeFile, zone, currentSessionTitle, settings, availableModels, onOpenSettings }: HeaderProps) {
    return (
        <header className="app-header">
            <div className="header-title-container">
                <div className="header-breadcrumbs">
                    <h1 onClick={onNewChat} title="Start New Session">Marie</h1>
                    {currentSessionTitle && <span className="breadcrumb-separator">/</span>}
                    {currentSessionTitle && (
                        <div className="header-session-title" title={currentSessionTitle}>
                            {currentSessionTitle}
                        </div>
                    )}
                    {activeFile && activeFile !== 'No active file' && (
                        <>
                            <span className="breadcrumb-separator">/</span>
                            <div className="header-file-breadcrumb" title={`Active context: ${activeFile}`}>
                                <span className="file-icon">📄</span>
                                <span className="file-name">{activeFile}</span>
                                {zone && (
                                    <span className={`zone-chip-mini ${zone}`}>
                                        {zone === 'joyful' && 'Joy'}
                                        {zone === 'infrastructure' && 'Infra'}
                                        {zone === 'plumbing' && 'Plumbing'}
                                    </span>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>
            <div className="header-actions">
                <button className="icon-button" onClick={onOpenHistory} title="View Session History">
                    <ClockIcon width={18} height={18} />
                </button>
                <div
                    className="provider-badge"
                    onClick={() => onOpenSettings?.()}
                    title="Click to change Provider/Model"
                >
                    <div className="provider-icon-container">
                        <SparkleIcon width={14} height={14} />
                        <span className="status-dot"></span>
                    </div>
                    <div className="provider-info">
                        <span className="provider-name">{settings.aiProvider}</span>
                        <span className="model-name">{availableModels.find(m => m.id === settings.model)?.name || settings.model}</span>
                    </div>
                    <ChevronDownIcon width={12} height={12} className="provider-chevron" />
                </div>
            </div>
        </header>
    )
}
