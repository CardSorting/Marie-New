import { useEffect, useState, useRef } from 'react';

export type StreamStage =
    | 'idle'
    | 'thinking'
    | 'planning'
    | 'responding'
    | 'calling_tool'
    | 'editing'
    | 'finalizing'
    | 'done'
    | 'error';

interface StreamStatusProps {
    stage: StreamStage;
    startedAt: number | null;
    stepCount: number;
    toolCount: number;
    completionPercent?: number;
    currentStep?: string;
    usage?: {
        inputTokens?: number;
        outputTokens?: number;
        totalTokens?: number;
        reasoningTokens?: number;
    };
    lifecycleStage?: 'sprout' | 'bloom' | 'compost';
    ritualComplete?: boolean;
}

const stageLabels: Record<StreamStage, string> = {
    idle: 'Ready',
    thinking: 'Thinking',
    planning: 'Planning',
    responding: 'Responding',
    calling_tool: 'Using Tool',
    editing: 'Editing',
    finalizing: 'Finalizing',
    done: 'Complete',
    error: 'Error',
};

const stageEmojis: Record<StreamStage, string> = {
    idle: '✨',
    thinking: '🧠',
    planning: '📋',
    responding: '💬',
    calling_tool: '🔧',
    editing: '✏️',
    finalizing: '🎯',
    done: '✅',
    error: '❌',
};

function formatElapsed(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (minutes > 0) {
        return `${minutes}m ${secs}s`;
    }
    return `${secs}s`;
}

function formatTokens(n: number | undefined): string {
    if (n === undefined) return '—';
    if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
    return n.toString();
}

export function StreamStatus({
    stage,
    startedAt,
    stepCount,
    toolCount,
    currentStep,
    usage,
    completionPercent = 0,
    lifecycleStage,
    ritualComplete
}: StreamStatusProps) {
    const [elapsed, setElapsed] = useState(0);
    const [stepHistory, setStepHistory] = useState<string[]>([]);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Track step history
    useEffect(() => {
        if (currentStep && currentStep !== stepHistory[0]) {
            setStepHistory(prev => [currentStep, ...prev].slice(0, 3));
        }
    }, [currentStep]);

    // Reset history when starting fresh
    useEffect(() => {
        if (stage === 'thinking' && stepCount === 0) {
            setStepHistory([]);
        }
    }, [stage, stepCount]);

    useEffect(() => {
        if (startedAt && stage !== 'idle' && stage !== 'done' && stage !== 'error') {
            // Start timer
            setElapsed(Date.now() - startedAt);
            intervalRef.current = setInterval(() => {
                setElapsed(Date.now() - startedAt);
            }, 100);
        } else {
            // Stop timer
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
        }

        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
            }
        };
    }, [startedAt, stage]);

    // Don't show when idle
    if (stage === 'idle') {
        return null;
    }

    const isActive = stage !== 'done' && stage !== 'error';

    return (
        <div className={`stream-status ${isActive ? 'active' : 'completed'}`}>
            <div className="stream-status-header">
                <div className={`stage-indicator ${stage}`}>
                    <span className="stage-emoji">{stageEmojis[stage]}</span>
                    <span className="stage-label">{stageLabels[stage]}</span>
                    {isActive && <span className="stage-pulse" />}
                </div>
                <div className="stream-timer">
                    <span className="timer-icon">⏱️</span>
                    <span className="timer-value">{formatElapsed(elapsed)}</span>
                </div>
                {ritualComplete && (
                    <div className="ritual-badge" title="Mindfulness Ritual Complete">
                        <span className="ritual-icon">🧘‍♂️</span>
                        <span className="ritual-text">Aligned</span>
                    </div>
                )}
                {lifecycleStage && (
                    <div className={`lifecycle-badge ${lifecycleStage}`}>
                        <span className="lifecycle-icon">
                            {lifecycleStage === 'sprout' ? '🌱' : lifecycleStage === 'bloom' ? '🌸' : '🍂'}
                        </span>
                        <span className="lifecycle-label">
                            {lifecycleStage.charAt(0).toUpperCase() + lifecycleStage.slice(1)}
                        </span>
                    </div>
                )}
            </div>

            <div className="stream-step-history">
                {stepHistory.map((step, i) => (
                    <div key={`${step}-${i}`} className={`step-history-item i-${i}`}>
                        <span className="step-arrow">{i === 0 ? '→' : '·'}</span>
                        <span className="step-text">{step}</span>
                    </div>
                ))}
            </div>

            <div className="stream-stats">
                {stepCount > 0 && (
                    <div className="stat-chip">
                        <span className="stat-label">Steps</span>
                        <span className="stat-value">{stepCount}</span>
                    </div>
                )}
                {toolCount > 0 && (
                    <div className="stat-chip">
                        <span className="stat-label">Tools</span>
                        <span className="stat-value">{toolCount}</span>
                    </div>
                )}
                {usage?.totalTokens && (
                    <div className="stat-chip tokens">
                        <span className="stat-label">Tokens</span>
                        <span className="stat-value">{formatTokens(usage.totalTokens)}</span>
                    </div>
                )}
                {usage?.reasoningTokens && (
                    <div className="stat-chip reasoning">
                        <span className="stat-label">Reasoning</span>
                        <span className="stat-value">{formatTokens(usage.reasoningTokens)}</span>
                    </div>
                )}
            </div>

            <div className="stream-progress-bar-container">
                <div
                    className="stream-progress-bar"
                    style={{ width: `${completionPercent}%` }}
                />
            </div>
        </div >
    );
}
