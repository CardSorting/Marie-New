import { useState, useEffect, useRef } from 'react';
import type {
    MessageType,
    MarieStatus,
    Settings,
    ToastType,
    StreamStage,
    ProgressUpdatePayload,
    CheckpointPayload,
    ProgressObjective,
    JoyZone,
    ApprovalRequestPayload
} from '../types';

export function useMarie() {
    // Persistence: Load initial state from VS Code
    const initialState = vscode.getState() || {};

    const [messages, setMessages] = useState<MessageType[]>(initialState.messages || []);
    // Ensure Messages is always an array
    useEffect(() => {
        if (!Array.isArray(messages)) {
            setMessages([]);
        }
    }, []);

    const [marieStatus, setMarieStatus] = useState<MarieStatus>('idle');
    const [isClearModalOpen, setIsClearModalOpen] = useState(false);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [settings, setSettings] = useState<Settings>(initialState.settings || {
        aiProvider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
    });
    const [toasts, setToasts] = useState<ToastType[]>([]);
    const [sessions, setSessions] = useState<any[]>(initialState.sessions || []);
    const [currentSessionId, setCurrentSessionId] = useState<string | null>(initialState.currentSessionId || null);
    const [isSessionListOpen, setIsSessionListOpen] = useState(false);
    const [activeFile, setActiveFile] = useState('No active file');
    const [joyScore, setJoyScore] = useState(100);
    const [showSparkles, setShowSparkles] = useState(false);
    const [projectHealth, setProjectHealth] = useState<{
        average: number;
        log: { id: string, description: string, timestamp: number, points: number }[];
        clutterCount: number;
        joyfulFiles: number;
        plumbingFiles: number;
        zoningViolations: number;
        migrationAlerts?: { file: string, reason: string }[];
        clusteringAlerts?: { zone: string, fileCount: number, suggestedClusters: string[], reason: string }[];
        isJoyful?: boolean;
    } | null>(null);

    const [lettingGoFile, setLettingGoFile] = useState<{ fileName: string, lines: number, fullPath: string } | null>(null);
    const [currentZone, setCurrentZone] = useState<JoyZone>(null);
    const [sproutingFile, setSproutingFile] = useState<{ fileName: string, suggestedPath?: string } | null>(null);
    const [isVitalityOpen, setIsVitalityOpen] = useState(false);

    // Streaming status state
    const [streamStage, setStreamStage] = useState<StreamStage>('idle');
    const [streamStartedAt, setStreamStartedAt] = useState<number | null>(null);
    const [stepCount, setStepCount] = useState(0);
    const [toolCount, setToolCount] = useState(0);
    const [reasoning, setReasoning] = useState('');
    const [currentStepLabel, setCurrentStepLabel] = useState('');
    const [tokenUsage, setTokenUsage] = useState<{
        inputTokens?: number;
        outputTokens?: number;
        totalTokens?: number;
        reasoningTokens?: number;
    } | null>(null);
    const [progressObjectives, setProgressObjectives] = useState<ProgressObjective[]>([]);
    const [activeObjectiveId, setActiveObjectiveId] = useState<string | undefined>(undefined);
    const [completionPercent, setCompletionPercent] = useState(0);
    const [progressContext, setProgressContext] = useState('');
    const [achievements, setAchievements] = useState<string[]>([]);
    const [checkpoint, setCheckpoint] = useState<CheckpointPayload | null>(null);
    const [runError, setRunError] = useState<string | null>(null);
    const [lifecycleStage, setLifecycleStage] = useState<'sprout' | 'bloom' | 'compost' | undefined>();
    const [ritualComplete, setRitualComplete] = useState<boolean>(false);
    const [activeFilePath, setActiveFilePath] = useState<string | undefined>(undefined);
    const [showProgressDetails, setShowProgressDetails] = useState(false);
    const [approvalRequest, setApprovalRequest] = useState<ApprovalRequestPayload | null>(null);
    const [availableModels, setAvailableModels] = useState<{ id: string, name: string }[]>([]);
    const [isLoadingModels, setIsLoadingModels] = useState(false);

    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const progressBufferRef = useRef<ProgressUpdatePayload | null>(null);
    const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Check project health on wake up
    useEffect(() => {
        vscode.postMessage({ type: 'getProjectHealth' });
    }, []);

    // Save state on changes
    useEffect(() => {
        vscode.setState({ messages, settings, sessions, currentSessionId });
    }, [messages, settings, sessions, currentSessionId]);

    const triggerSparkles = () => {
        setShowSparkles(true);
        setTimeout(() => setShowSparkles(false), 2000);
    };

    const getHealthClass = () => {
        if (joyScore >= 90) return 'health-high';
        if (joyScore < 60) return 'health-low';
        return '';
    };

    const showToast = (message: string) => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToasts(prev => {
            if (prev.length > 0 && prev[0].message === message) {
                return prev;
            }
            const id = Math.random().toString(36).substring(7);
            return [{ id, message }];
        });

        const duration = Math.max(3000, message.length * 50 + 1000);
        toastTimerRef.current = setTimeout(() => {
            setToasts([]);
            toastTimerRef.current = null;
        }, duration);
    };

    const getCurrentTime = () => {
        return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const confirmClearSession = () => {
        setMessages([]);
        setIsClearModalOpen(false);
        setToasts(prev => [...prev, {
            id: Date.now().toString(),
            message: "Session cleared with gratitude. ✨",
            type: 'success'
        }]);
        triggerSparkles();
    };

    // Message Handler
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

    const sendMessage = (text: string) => {
        const trimmedText = text.trim();
        if (!trimmedText) return;

        // Slash Commands
        if (trimmedText === '/clear') {
            confirmClearSession();
            return;
        }

        if (trimmedText === '/tidy') {
            setMessages(prev => [...prev, {
                role: 'user',
                text: trimmedText,
                timestamp: getCurrentTime()
            }]);
            vscode.postMessage({ type: 'requestTidy' });
            setMessages(prev => [...prev, {
                role: 'marie',
                text: "Tidying up your file... ✨",
                timestamp: getCurrentTime()
            }]);
            triggerSparkles();
            return;
        }

        if (trimmedText === '/commit') {
            const commitMsg = "Generate a joyful commit message for the staged changes.";
            setMessages(prev => [...prev, {
                role: 'user',
                text: "/commit",
                timestamp: getCurrentTime()
            }]);
            setMarieStatus('thinking');
            vscode.postMessage({ type: 'onMessage', value: commitMsg });
            return;
        }

        if (trimmedText === '/help') {
            setMessages(prev => [...prev, {
                role: 'user',
                text: trimmedText,
                timestamp: getCurrentTime()
            }]);

            setTimeout(() => {
                setMessages(prev => [...prev, {
                    role: 'marie',
                    text: "**Available Commands:**\n\n- `/tidy` - Format & organize imports\n- `/commit` - Generate a joyful commit message\n- `/clear` - Clear the session history\n- `/help` - Show this help message",
                    timestamp: getCurrentTime()
                }]);
            }, 200);
            return;
        }

        setMessages(prev => [...prev, {
            role: 'user',
            text: trimmedText,
            timestamp: getCurrentTime()
        }]);
        setMarieStatus('thinking');
        vscode.postMessage({ type: 'onMessage', value: trimmedText });
    };

    const handleStop = () => {
        if (marieStatus !== 'idle') {
            vscode.postMessage({ type: 'stop' });
            setMarieStatus('idle');
        }
    };

    const requestClearSession = () => {
        if (messages.length > 0) {
            setIsClearModalOpen(true);
        }
    };

    const handleSaveSettings = (newSettings: Settings) => {
        setSettings(newSettings);
        setIsSettingsOpen(false);
        vscode.postMessage({ type: 'updateSettings', value: newSettings });
    };

    const handleLettingGoConfirm = () => {
        if (lettingGoFile) {
            vscode.postMessage({ type: 'confirmDelete', value: lettingGoFile.fullPath });
            setLettingGoFile(null);
            triggerSparkles(); // Celebrate the release
        }
    };

    const handleApprovalRespond = (requestId: string, approved: boolean) => {
        vscode.postMessage({
            type: 'toolApprovalResponse',
            value: { requestId, approved }
        });
        setApprovalRequest(null);
    };

    const createNewSession = () => {
        vscode.postMessage({ type: 'newSession' });
        setIsSessionListOpen(false);
    };

    const switchSession = (id: string) => {
        vscode.postMessage({ type: 'loadSession', value: id });
        setIsSessionListOpen(false);
    };

    const removeSession = (id: string) => {
        vscode.postMessage({ type: 'deleteSession', value: id });
    };

    const renameSession = (id: string, title: string) => {
        vscode.postMessage({ type: 'renameSession', value: { id, title } });
    };

    const togglePinSession = (id: string) => {
        vscode.postMessage({ type: 'togglePinSession', value: id });
    };

    const fetchModels = (provider: 'anthropic' | 'openrouter' | 'cerebras') => {
        setIsLoadingModels(true);
        vscode.postMessage({ type: 'fetchModels', provider });
    };

    return {
        state: {
            messages,
            marieStatus,
            settings,
            activeFile,
            joyScore,
            projectHealth,
            lettingGoFile,
            currentZone,
            sproutingFile,
            toasts,
            sessions,
            currentSessionId,
            availableModels,
            isLoadingModels,
        },
        ui: {

            isVitalityOpen,
            isSettingsOpen,
            isClearModalOpen,
            isSessionListOpen,
            showSparkles,

            setIsVitalityOpen,
            setIsSettingsOpen,
            setIsClearModalOpen,
            setIsSessionListOpen,
            setLettingGoFile,
            setSproutingFile,
            triggerSparkles,
            getHealthClass,
        },
        stream: {
            streamStage,
            streamStartedAt,
            stepCount,
            toolCount,
            reasoning,
            currentStepLabel,
            tokenUsage,
            progressObjectives,
            completionPercent,
            progressContext,
            achievements,
            checkpoint,
            runError,
            activeObjectiveId,
            lifecycleStage,
            ritualComplete,
            activeFilePath,
            showProgressDetails,
            approvalRequest,
            setShowProgressDetails,
            setApprovalRequest,
            handleApprovalRespond
        },
        actions: {
            sendMessage,
            handleStop,
            requestClearSession,
            handleSaveSettings,
            handleLettingGoConfirm,
            confirmClearSession,
            createNewSession,
            switchSession,
            removeSession,
            renameSession,
            togglePinSession,
            fetchModels,
        }
    };
}
