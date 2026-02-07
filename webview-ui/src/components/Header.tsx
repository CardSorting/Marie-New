import { TrashIcon, SettingsIcon, HeartIcon } from '../plumbing/ui/Icons'

interface HeaderProps {
    onClear: () => void;
    onOpenSettings: () => void;
    onOpenVitality: () => void;
    activeFile?: string;
    zone?: 'joyful' | 'infrastructure' | 'plumbing' | null;
}

export function Header({ onClear, onOpenSettings, onOpenVitality, activeFile, zone }: HeaderProps) {
    return (
        <header className="app-header">
            <div className="header-title">
                <h1>Marie</h1>
                {activeFile && activeFile !== 'No active file' && (
                    <div className="header-file-info">
                        <div className="active-file-badge" title={`Marie is aware of ${activeFile}`}>
                            <span className="file-icon">📄</span>
                            {activeFile}
                        </div>
                        {zone && (
                            <div className={`zone-badge ${zone}`} title={`This file is in the ${zone} zone.`}>
                                {zone === 'joyful' && '✨ Joyful'}
                                {zone === 'infrastructure' && '🏗️ Infra'}
                                {zone === 'plumbing' && '🔧 Plumbing'}
                            </div>
                        )}
                    </div>
                )}
            </div>
            <div className="header-actions" style={{ display: 'flex', gap: '8px' }}>
                <button className="icon-button" onClick={onOpenVitality} title="Project Vitality">
                    <HeartIcon width={18} height={18} style={{ color: '#ec4899' }} />
                </button>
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
