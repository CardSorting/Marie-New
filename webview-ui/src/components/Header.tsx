import { TrashIcon, SettingsIcon } from '../plumbing/ui/Icons'

interface HeaderProps {
    onClear: () => void;
    onOpenSettings: () => void;
    activeFile?: string;
}

export function Header({ onClear, onOpenSettings, activeFile }: HeaderProps) {
    return (
        <header className="app-header">
            <div className="header-title">
                <h1>Marie</h1>
                {activeFile && activeFile !== 'No active file' && (
                    <div className="active-file-badge" title={`Marie is aware of ${activeFile}`}>
                        <span className="file-icon">📄</span>
                        {activeFile}
                    </div>
                )}
            </div>
            <div className="header-actions" style={{ display: 'flex', gap: '8px' }}>
                <button className="icon-button" onClick={onOpenSettings} title="Settings">
                    <SettingsIcon width={18} height={18} />
                </button>
                <button className="icon-button" onClick={onClear} title="Clear Chat">
                    <TrashIcon width={18} height={18} />
                </button>
            </div>
        </header>
    )
}
