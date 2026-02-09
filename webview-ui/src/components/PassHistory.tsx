import { History, Sparkles, Trash2 } from 'lucide-react';

interface PassHistoryProps {
    history: Array<{ pass: number, summary: string, reflection: string }>;
    metrics?: { cherishedFiles: string[], releasedDebtCount: number };
}

export function PassHistory({ history, metrics }: PassHistoryProps) {
    if ((!history || history.length === 0) && (!metrics || (metrics.cherishedFiles.length === 0 && metrics.releasedDebtCount === 0))) {
        return null;
    }

    return (
        <div className="retrospective-wisdom-container">
            {metrics && (metrics.cherishedFiles.length > 0 || metrics.releasedDebtCount > 0) && (
                <div className="garden-impact-grid">
                    <div className="impact-card cherished">
                        <div className="impact-header">
                            <Sparkles size={14} />
                            <span>Cherished Improvements</span>
                        </div>
                        <div className="impact-value">+{metrics.cherishedFiles.length}</div>
                        <div className="impact-subtitle">Joyful files grew</div>
                    </div>
                    <div className="impact-card released">
                        <div className="impact-header">
                            <Trash2 size={14} />
                            <span>Released Debt</span>
                        </div>
                        <div className="impact-value">{metrics.releasedDebtCount}</div>
                        <div className="impact-subtitle">Debt points cleared</div>
                    </div>
                </div>
            )}

            {history.length > 0 && (
                <div className="pass-timeline">
                    <div className="timeline-header">
                        <History size={14} />
                        <span>Marie's Reflections</span>
                    </div>
                    <div className="timeline-items">
                        {[...history].reverse().map((item, idx) => (
                            <div key={item.pass} className="timeline-item">
                                <div className="timeline-marker">
                                    <div className="marker-dot"></div>
                                    {idx < history.length - 1 && <div className="marker-line"></div>}
                                </div>
                                <div className="timeline-content">
                                    <div className="pass-meta">Pass #{item.pass}</div>
                                    <div className="pass-summary">{item.summary}</div>
                                    <div className="pass-reflection italic">"{item.reflection}"</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
