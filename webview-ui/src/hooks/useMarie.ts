import { useState, useEffect, useRef } from 'react';
import type {
    MessageType,
    MarieStatus,
    Settings,
    ToastType,
    StreamStage,
    CheckpointPayload,
    ProgressObjective,
    JoyZone,
    ApprovalRequestPayload
} from '../types';
import { vscode } from '../utils/vscode';
import { useMarieEffects } from './useMarieEffects';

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
    const [passHistory, setPassHistory] = useState<Array<{ pass: number, summary: string, reflection: string }>>([]);
    const [gardenMetrics, setGardenMetrics] = useState<{ cherishedFiles: string[], releasedDebtCount: number }>({ cherishedFiles: [], releasedDebtCount: 0 });
    const [showProgressDetails, setShowProgressDetails] = useState(false);
    const [approvalRequest, setApprovalRequest] = useState<ApprovalRequestPayload | null>(null);
    const [availableModels, setAvailableModels] = useState<{ id: string, name: string }[]>([]);
    const [isLoadingModels, setIsLoadingModels] = useState(false);

    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

    // Use effects hook for message handling
    useMarieEffects({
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
    }, {
        triggerSparkles,
        showToast,
        confirmClearSession
    });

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
            passHistory,
            gardenMetrics,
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
