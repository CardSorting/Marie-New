import { useEffect, useRef } from 'react';

import type {
    MessageType,
    MarieStatus,
    Settings,
    StreamStage,
    ProgressUpdatePayload,
    CheckpointPayload,
    ProgressObjective,
    JoyZone,
    ApprovalRequestPayload
} from '../types';

export interface MarieSetters {
    setMessages: React.Dispatch<React.SetStateAction<MessageType[]>>;
    setMarieStatus: React.Dispatch<React.SetStateAction<MarieStatus>>;
    setStreamStage: React.Dispatch<React.SetStateAction<StreamStage>>;
    setCurrentStepLabel: React.Dispatch<React.SetStateAction<string>>;
    setSettings: React.Dispatch<React.SetStateAction<Settings>>;
    setSessions: React.Dispatch<React.SetStateAction<any[]>>;
    setCurrentSessionId: React.Dispatch<React.SetStateAction<string | null>>;
    setActiveFile: React.Dispatch<React.SetStateAction<string>>;
    setCurrentZone: React.Dispatch<React.SetStateAction<JoyZone>>;
    setJoyScore: React.Dispatch<React.SetStateAction<number>>;
    setProjectHealth: React.Dispatch<React.SetStateAction<any>>;
    setLettingGoFile: React.Dispatch<React.SetStateAction<any>>;
    setSproutingFile: React.Dispatch<React.SetStateAction<any>>;
    setStreamStartedAt: React.Dispatch<React.SetStateAction<number | null>>;
    setStepCount: React.Dispatch<React.SetStateAction<number>>;
    setToolCount: React.Dispatch<React.SetStateAction<number>>;
    setReasoning: React.Dispatch<React.SetStateAction<string>>;
    setTokenUsage: React.Dispatch<React.SetStateAction<any>>;
    setProgressObjectives: React.Dispatch<React.SetStateAction<ProgressObjective[]>>;
    setActiveObjectiveId: React.Dispatch<React.SetStateAction<string | undefined>>;
    setCompletionPercent: React.Dispatch<React.SetStateAction<number>>;
    setProgressContext: React.Dispatch<React.SetStateAction<string>>;
    setAchievements: React.Dispatch<React.SetStateAction<string[]>>;
    setCheckpoint: React.Dispatch<React.SetStateAction<CheckpointPayload | null>>;
    setRunError: React.Dispatch<React.SetStateAction<string | null>>;
    setLifecycleStage: React.Dispatch<React.SetStateAction<'sprout' | 'bloom' | 'compost' | undefined>>;
    setRitualComplete: React.Dispatch<React.SetStateAction<boolean>>;
    setActiveFilePath: React.Dispatch<React.SetStateAction<string | undefined>>;
    setPassHistory: React.Dispatch<React.SetStateAction<Array<{ pass: number, summary: string, reflection: string }>>>;
    setGardenMetrics: React.Dispatch<React.SetStateAction<{ cherishedFiles: string[], releasedDebtCount: number }>>;
    setApprovalRequest: React.Dispatch<React.SetStateAction<ApprovalRequestPayload | null>>;
    setAvailableModels: React.Dispatch<React.SetStateAction<{ id: string, name: string }[]>>;
    setIsLoadingModels: React.Dispatch<React.SetStateAction<boolean>>;
}

export interface MarieActions {
    triggerSparkles: () => void;
    showToast: (message: string) => void;
    confirmClearSession: () => void;
}

export function useMarieEffects(setters: MarieSetters, actions: MarieActions) {
    const progressBufferRef = useRef<ProgressUpdatePayload | null>(null);
    const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const {
        setMessages,
        setMarieStatus,
        setStreamStage,
        setCurrentStepLabel,
        setSettings,
        setSessions,
        setCurrentSessionId,
        setActiveFile,
        setCurrentZone,
        setJoyScore,
        setProjectHealth,
        setLettingGoFile,
        setSproutingFile,
        setStreamStartedAt,
        setStepCount,
        setToolCount,
        setReasoning,
        setTokenUsage,
        setProgressObjectives,
        setActiveObjectiveId,
        setCompletionPercent,
        setProgressContext,
        setAchievements,
        setCheckpoint,
        setRunError,
        setLifecycleStage,
        setRitualComplete,
        setActiveFilePath,
        setPassHistory,
        setGardenMetrics,
        setApprovalRequest,
        setAvailableModels,
        setIsLoadingModels
    } = setters;

    const { triggerSparkles, showToast, confirmClearSession } = actions;

    const getCurrentTime = () => {
        return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const message = event.data;
            if (message.type === 'onResponse') {
                setMarieStatus('idle');
                setStreamStage('done');
                setCurrentStepLabel('Completed');
                setMessages(prev => {
                    const lastMsg = prev[prev.length - 1];
                    // If we have a streaming message, finalize it
                    if (lastMsg && lastMsg.role === 'marie') {
                        return [
                            ...prev.slice(0, -1),
                            {
                                ...lastMsg,
                                text: message.value,
                                timestamp: getCurrentTime()
                            }
                        ];
                    }
                    // Fallback if no stream occurred
                    return [...prev, {
                        role: 'marie',
                        text: message.value,
                        timestamp: getCurrentTime()
                    }];
                });
                if (message.value.includes('✓') || message.value.includes('✨') || message.value.length < 50) {
                    triggerSparkles();
                }
            } else if (message.type === 'onStreamUpdate') {
                const chunk = message.value;
                setMarieStatus('responding');
                setMessages(prev => {
                    const lastMsg = prev[prev.length - 1];
                    if (lastMsg && lastMsg.role === 'marie') {
                        return [
                            ...prev.slice(0, -1),
                            { ...lastMsg, text: lastMsg.text + chunk }
                        ];
                    } else {
                        return [...prev, {
                            role: 'marie',
                            text: chunk,
                            timestamp: getCurrentTime()
                        }];
                    }
                });
            } else if (message.type === 'onSettings') {
                const { sessions: initialSessions, currentSessionId: initialId, ...restSettings } = message.value;
                setSettings(restSettings);
                if (initialSessions) setSessions(initialSessions);
                if (initialId) setCurrentSessionId(initialId);
            } else if (message.type === 'onSessionsList') {
                if (message.value.sessions) {
                    setSessions(message.value.sessions);
                    if (message.value.currentSessionId) setCurrentSessionId(message.value.currentSessionId);
                } else {
                    // Fallback for old simple list format just in case
                    setSessions(message.value);
                }
            } else if (message.type === 'onSessionLoaded') {
                // Backend sends the full message list for the loaded session
                const loadedMessages = message.value.map((m: any) => {
                    let text = '';
                    let variant: 'tool-call' | undefined = undefined;
                    let toolName = m.toolName;
                    let toolInput = m.toolInput;
                    const diff = m.diff;

                    if (Array.isArray(m.content)) {
                        // Handle complex content blocks
                        const textBlock = m.content.find((c: any) => c.type === 'text');
                        if (textBlock) {
                            text = textBlock.text;
                        }

                        const toolUseBlock = m.content.find((c: any) => c.type === 'tool_use');
                        if (toolUseBlock) {
                            variant = 'tool-call';
                            toolName = toolUseBlock.name;
                            toolInput = toolUseBlock.input;
                        }
                    } else {
                        // Handle simple string content
                        text = m.content || '';
                        if (m.role === 'marie' && !text) {
                            variant = 'tool-call';
                        }
                    }

                    return {
                        role: m.role,
                        text,
                        timestamp: getCurrentTime(), // Approximate or we could store it in Marie.ts
                        variant,
                        toolName,
                        toolInput,
                        diff
                    };
                });
                setMessages(loadedMessages);
                setMarieStatus('idle');
                triggerSparkles();
            } else if (message.type === 'onToast') {
                showToast(message.value);
            } else if (message.type === 'onActiveFile') {
                const filePath = message.value;
                setActiveFile(filePath);

                // Calculate Zone
                if (filePath.includes('/domain/') || filePath.includes('/core/')) {
                    setCurrentZone('joyful');
                } else if (filePath.includes('/infrastructure/') || filePath.includes('/services/')) {
                    setCurrentZone('infrastructure');
                } else if (filePath.includes('/plumbing/') || filePath.includes('/utils/')) {
                    setCurrentZone('plumbing');
                } else {
                    setCurrentZone(null);
                }
            } else if (message.type === 'triggerClear') {
                confirmClearSession();
            } else if (message.type === 'onJoyScore') {
                setJoyScore(message.value.score);
            } else if (message.type === 'onProjectHealth') {
                setProjectHealth(message.value);
            } else if (message.type === 'requestLettingGo') {
                setLettingGoFile(message.value);
            } else if (message.type === 'onNewFile') {
                setSproutingFile({
                    fileName: message.value,
                    suggestedPath: message.suggestedPath
                });
            } else if (message.type === 'onRunStart') {
                setStreamStartedAt(message.value.timestamp);
                setStreamStage('thinking');
                setStepCount(0);
                setToolCount(0);
                setReasoning('');
                setTokenUsage(null);
                setCurrentStepLabel('Preparing objectives...');
                setRunError(null);
                setCheckpoint(null);
                setLifecycleStage(undefined);
                setRitualComplete(false);
                setPassHistory([]);
                setGardenMetrics({ cherishedFiles: [], releasedDebtCount: 0 });
            } else if (message.type === 'onRunComplete') {
                setStreamStage('done');
                setCurrentStepLabel('Completed');
                if (message.value?.steps) {
                    setStepCount(message.value.steps);
                }
                if (message.value?.tools !== undefined) {
                    setToolCount(message.value.tools);
                }
                if (message.value?.usage) {
                    setTokenUsage(message.value.usage);
                }
            } else if (message.type === 'onStageChange') {
                setStreamStage(message.value.stage as StreamStage);
                if (message.value.label) {
                    setCurrentStepLabel(message.value.label);
                }
            } else if (message.type === 'onStepUpdate') {
                setStepCount(message.value.step);
                setCurrentStepLabel(message.value.label || '');
            } else if (message.type === 'onReasoningUpdate') {
                setReasoning(prev => prev + message.value);
            } else if (message.type === 'onUsageUpdate') {
                setTokenUsage(message.value);
            } else if (message.type === 'onToolCall') {
                const tool = message.value;
                setToolCount(prev => prev + 1);
                setMessages(prev => [...prev, {
                    role: 'marie',
                    text: '', // Tool calls don't need text
                    timestamp: getCurrentTime(),
                    variant: 'tool-call',
                    toolName: tool.name,
                    toolInput: tool.input,
                    diff: tool.diff
                }]);
            } else if (message.type === 'onToolDelta') {
                const delta = message.value;
                setMessages(prev => {
                    const lastMsg = prev[prev.length - 1];

                    // If the last message is marie's, update it. If not, create a placeholder.
                    if (lastMsg && lastMsg.role === 'marie') {
                        // Update existing tool-call or transition thinking bubble
                        const isTargetMsg = lastMsg.variant === 'tool-call' && (lastMsg.toolName === delta.name || !lastMsg.toolName);

                        if (isTargetMsg) {
                            return [
                                ...prev.slice(0, -1),
                                {
                                    ...lastMsg,
                                    variant: 'tool-call',
                                    toolName: delta.name || lastMsg.toolName,
                                    toolInput: (lastMsg.toolInput || '') + delta.inputDelta
                                }
                            ];
                        }
                    }

                    // If we fall through, this is the very first delta of a new tool call sequence
                    return [
                        ...prev,
                        {
                            role: 'marie',
                            variant: 'tool-call',
                            toolName: delta.name,
                            toolInput: delta.inputDelta,
                            text: '',
                            timestamp: getCurrentTime()
                        }
                    ];
                });
            } else if (message.type === 'onProgressUpdate') {
                const payload = message.value as ProgressUpdatePayload;
                progressBufferRef.current = payload;

                if (!progressTimerRef.current) {
                    progressTimerRef.current = setTimeout(() => {
                        const buffered = progressBufferRef.current;
                        if (buffered) {
                            setProgressObjectives(buffered.objectives || []);
                            setActiveObjectiveId(buffered.activeObjectiveId);
                            setCompletionPercent(buffered.completionPercent || 0);
                            setProgressContext(buffered.context || '');
                            setAchievements(buffered.achieved || []);
                            setActiveFilePath(buffered.activeFilePath);
                            if (buffered.passHistory) setPassHistory(buffered.passHistory);
                            if (buffered.metrics) setGardenMetrics(buffered.metrics);
                        }
                        progressTimerRef.current = null;
                    }, 100); // 100ms throttle for visual stability
                }
            } else if (message.type === 'onCheckpointState') {
                const payload = message.value as CheckpointPayload;
                setCheckpoint(payload);
            } else if (message.type === 'onRunError') {
                setRunError(message.value?.message || 'Unknown run error');
                setStreamStage('error');
                // Cleanup: ensure no dangling 'executing' states
                setMessages(prev => {
                    const lastMsg = prev[prev.length - 1];
                    if (lastMsg && lastMsg.role === 'marie' && lastMsg.variant === 'tool-call' && !lastMsg.toolInput) {
                        return prev.slice(0, -1);
                    }
                    return prev;
                });
            } else if (message.type === 'onRitualUpdate') {
                const event = message.value;
                if (event.lifecycleStage) setLifecycleStage(event.lifecycleStage);
                if (event.ritualComplete !== undefined) setRitualComplete(event.ritualComplete);
            } else if (message.type === 'onModels') {
                setAvailableModels(message.value);
                setIsLoadingModels(false);
            }

            // Direct event handling from Marie.ts callbacks
            if (message.value && message.value.type === 'approval_request') {
                const event = message.value;
                setApprovalRequest({
                    requestId: event.requestId,
                    toolName: event.toolName,
                    toolInput: event.toolInput
                });
            }
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, []);
}
