import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type {
    MessageType,
    MarieStatus,
    Settings,
    ToastType,
    StreamStage,
    CheckpointPayload,
    ProgressObjective,
    JoyZone,
    ApprovalRequestPayload,
    ChatState,
    UIState,
    GardenState,
    StreamState
} from '../types';
import { vscode } from '../utils/vscode';
import { useMarieEffects } from './useMarieEffects';

export function useMarie() {
    // Persistence: Load initial state from VS Code
    const initialState = vscode.getState() || {};

    const [chat, setChat] = useState<ChatState>({
        messages: initialState.messages || [],
        marieStatus: 'idle',
        toasts: [],
        sessions: initialState.sessions || [],
        currentSessionId: initialState.currentSessionId || null,
        activeFile: 'No active file',
        lettingGoFile: null,
        sproutingFile: null,
        availableModels: [],
        isLoadingModels: false,
        approvalRequest: null,
    });

    const [ui, setUIState] = useState<UIState>({
        isClearModalOpen: false,
        isSettingsOpen: false,
        isSessionListOpen: false,
        isVitalityOpen: false,
        showSparkles: false,
        showProgressDetails: false,
    });

    const [garden, setGarden] = useState<GardenState>({
        joyScore: 100,
        projectHealth: null,
        currentZone: null,
        achievements: [],
        lifecycleStage: undefined,
        ritualComplete: false,
        passHistory: [],
        gardenMetrics: { cherishedFiles: [], releasedDebtCount: 0 },
    });

    const [stream, setStream] = useState<StreamState>({
        streamStage: 'idle',
        streamStartedAt: null,
        stepCount: 0,
        toolCount: 0,
        reasoning: '',
        currentStepLabel: '',
        tokenUsage: null,
        progressObjectives: [],
        activeObjectiveId: undefined,
        completionPercent: 0,
        progressContext: '',
        checkpoint: null,
        runError: null,
        activeFilePath: undefined,
    });

    const [settings, setSettings] = useState<Settings>(initialState.settings || {
        aiProvider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022'
    });

    // Individual standard setters for compatibility with useMarieEffects and existing logic
    // We use functional updates to ensure we're always working with the latest state
    const setMessages = useCallback((val: React.SetStateAction<MessageType[]>) => {
        setChat(prev => ({ ...prev, messages: typeof val === 'function' ? (val as any)(prev.messages) : val }));
    }, []);
    const setMarieStatus = useCallback((val: React.SetStateAction<MarieStatus>) => {
        setChat(prev => ({ ...prev, marieStatus: typeof val === 'function' ? (val as any)(prev.marieStatus) : val }));
    }, []);
    const setToasts = useCallback((val: React.SetStateAction<ToastType[]>) => {
        setChat(prev => ({ ...prev, toasts: typeof val === 'function' ? (val as any)(prev.toasts) : val }));
    }, []);
    const setSessions = useCallback((val: React.SetStateAction<any[]>) => {
        setChat(prev => ({ ...prev, sessions: typeof val === 'function' ? (val as any)(prev.sessions) : val }));
    }, []);
    const setCurrentSessionId = useCallback((val: React.SetStateAction<string | null>) => {
        setChat(prev => ({ ...prev, currentSessionId: typeof val === 'function' ? (val as any)(prev.currentSessionId) : val }));
    }, []);
    const setActiveFile = useCallback((val: React.SetStateAction<string>) => {
        setChat(prev => ({ ...prev, activeFile: typeof val === 'function' ? (val as any)(prev.activeFile) : val }));
    }, []);
    const setLettingGoFile = useCallback((val: React.SetStateAction<any | null>) => {
        setChat(prev => ({ ...prev, lettingGoFile: typeof val === 'function' ? (val as any)(prev.lettingGoFile) : val }));
    }, []);
    const setSproutingFile = useCallback((val: React.SetStateAction<any | null>) => {
        setChat(prev => ({ ...prev, sproutingFile: typeof val === 'function' ? (val as any)(prev.sproutingFile) : val }));
    }, []);
    const setAvailableModels = useCallback((val: React.SetStateAction<{ id: string, name: string }[]>) => {
        setChat(prev => ({ ...prev, availableModels: typeof val === 'function' ? (val as any)(prev.availableModels) : val }));
    }, []);
    const setIsLoadingModels = useCallback((val: React.SetStateAction<boolean>) => {
        setChat(prev => ({ ...prev, isLoadingModels: typeof val === 'function' ? (val as any)(prev.isLoadingModels) : val }));
    }, []);
    const setApprovalRequest = useCallback((val: React.SetStateAction<ApprovalRequestPayload | null>) => {
        setChat(prev => ({ ...prev, approvalRequest: typeof val === 'function' ? (val as any)(prev.approvalRequest) : val }));
    }, []);

    const setIsClearModalOpen = useCallback((val: React.SetStateAction<boolean>) => {
        setUIState(prev => ({ ...prev, isClearModalOpen: typeof val === 'function' ? (val as any)(prev.isClearModalOpen) : val }));
    }, []);
    const setIsSettingsOpen = useCallback((val: React.SetStateAction<boolean>) => {
        setUIState(prev => ({ ...prev, isSettingsOpen: typeof val === 'function' ? (val as any)(prev.isSettingsOpen) : val }));
    }, []);
    const setIsSessionListOpen = useCallback((val: React.SetStateAction<boolean>) => {
        setUIState(prev => ({ ...prev, isSessionListOpen: typeof val === 'function' ? (val as any)(prev.isSessionListOpen) : val }));
    }, []);
    const setIsVitalityOpen = useCallback((val: React.SetStateAction<boolean>) => {
        setUIState(prev => ({ ...prev, isVitalityOpen: typeof val === 'function' ? (val as any)(prev.isVitalityOpen) : val }));
    }, []);
    const setShowSparkles = useCallback((val: React.SetStateAction<boolean>) => {
        setUIState(prev => ({ ...prev, showSparkles: typeof val === 'function' ? (val as any)(prev.showSparkles) : val }));
    }, []);
    const setShowProgressDetails = useCallback((val: React.SetStateAction<boolean>) => {
        setUIState(prev => ({ ...prev, showProgressDetails: typeof val === 'function' ? (val as any)(prev.showProgressDetails) : val }));
    }, []);

    const setJoyScore = useCallback((val: React.SetStateAction<number>) => {
        setGarden(prev => ({ ...prev, joyScore: typeof val === 'function' ? (val as any)(prev.joyScore) : val }));
    }, []);
    const setProjectHealth = useCallback((val: React.SetStateAction<any | null>) => {
        setGarden(prev => ({ ...prev, projectHealth: typeof val === 'function' ? (val as any)(prev.projectHealth) : val }));
    }, []);
    const setCurrentZone = useCallback((val: React.SetStateAction<JoyZone>) => {
        setGarden(prev => ({ ...prev, currentZone: typeof val === 'function' ? (val as any)(prev.currentZone) : val }));
    }, []);
    const setAchievements = useCallback((val: React.SetStateAction<string[]>) => {
        setGarden(prev => ({ ...prev, achievements: typeof val === 'function' ? (val as any)(prev.achievements) : val }));
    }, []);
    const setLifecycleStage = useCallback((val: React.SetStateAction<'sprout' | 'bloom' | 'compost' | undefined>) => {
        setGarden(prev => ({ ...prev, lifecycleStage: typeof val === 'function' ? (val as any)(prev.lifecycleStage) : val }));
    }, []);
    const setRitualComplete = useCallback((val: React.SetStateAction<boolean>) => {
        setGarden(prev => ({ ...prev, ritualComplete: typeof val === 'function' ? (val as any)(prev.ritualComplete) : val }));
    }, []);
    const setPassHistory = useCallback((val: React.SetStateAction<Array<{ pass: number, summary: string, reflection: string }>>) => {
        setGarden(prev => ({ ...prev, passHistory: typeof val === 'function' ? (val as any)(prev.passHistory) : val }));
    }, []);
    const setGardenMetrics = useCallback((val: React.SetStateAction<{ cherishedFiles: string[], releasedDebtCount: number }>) => {
        setGarden(prev => ({ ...prev, gardenMetrics: typeof val === 'function' ? (val as any)(prev.gardenMetrics) : val }));
    }, []);

    const setStreamStage = useCallback((val: React.SetStateAction<StreamStage>) => {
        setStream(prev => ({ ...prev, streamStage: typeof val === 'function' ? (val as any)(prev.streamStage) : val }));
    }, []);
    const setStreamStartedAt = useCallback((val: React.SetStateAction<number | null>) => {
        setStream(prev => ({ ...prev, streamStartedAt: typeof val === 'function' ? (val as any)(prev.streamStartedAt) : val }));
    }, []);
    const setStepCount = useCallback((val: React.SetStateAction<number>) => {
        setStream(prev => ({ ...prev, stepCount: typeof val === 'function' ? (val as any)(prev.stepCount) : val }));
    }, []);
    const setToolCount = useCallback((val: React.SetStateAction<number>) => {
        setStream(prev => ({ ...prev, toolCount: typeof val === 'function' ? (val as any)(prev.toolCount) : val }));
    }, []);
    const setReasoning = useCallback((val: React.SetStateAction<string>) => {
        setStream(prev => ({ ...prev, reasoning: typeof val === 'function' ? (val as any)(prev.reasoning) : val }));
    }, []);
    const setCurrentStepLabel = useCallback((val: React.SetStateAction<string>) => {
        setStream(prev => ({ ...prev, currentStepLabel: typeof val === 'function' ? (val as any)(prev.currentStepLabel) : val }));
    }, []);
    const setTokenUsage = useCallback((val: React.SetStateAction<any | null>) => {
        setStream(prev => ({ ...prev, tokenUsage: typeof val === 'function' ? (val as any)(prev.tokenUsage) : val }));
    }, []);
    const setProgressObjectives = useCallback((val: React.SetStateAction<ProgressObjective[]>) => {
        setStream(prev => ({ ...prev, progressObjectives: typeof val === 'function' ? (val as any)(prev.progressObjectives) : val }));
    }, []);
    const setActiveObjectiveId = useCallback((val: React.SetStateAction<string | undefined>) => {
        setStream(prev => ({ ...prev, activeObjectiveId: typeof val === 'function' ? (val as any)(prev.activeObjectiveId) : val }));
    }, []);
    const setCompletionPercent = useCallback((val: React.SetStateAction<number>) => {
        setStream(prev => ({ ...prev, completionPercent: typeof val === 'function' ? (val as any)(prev.completionPercent) : val }));
    }, []);
    const setProgressContext = useCallback((val: React.SetStateAction<string>) => {
        setStream(prev => ({ ...prev, progressContext: typeof val === 'function' ? (val as any)(prev.progressContext) : val }));
    }, []);
    const setCheckpoint = useCallback((val: React.SetStateAction<CheckpointPayload | null>) => {
        setStream(prev => ({ ...prev, checkpoint: typeof val === 'function' ? (val as any)(prev.checkpoint) : val }));
    }, []);
    const setRunError = useCallback((val: React.SetStateAction<string | null>) => {
        setStream(prev => ({ ...prev, runError: typeof val === 'function' ? (val as any)(prev.runError) : val }));
    }, []);
    const setActiveFilePath = useCallback((val: React.SetStateAction<string | undefined>) => {
        setStream(prev => ({ ...prev, activeFilePath: typeof val === 'function' ? (val as any)(prev.activeFilePath) : val }));
    }, []);

    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const persistenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Initial array validation
    useEffect(() => {
        if (!Array.isArray(chat.messages)) {
            setMessages([]);
        }
    }, [chat.messages, setMessages]);

    // Check project health on wake up
    useEffect(() => {
        vscode.postMessage({ type: 'getProjectHealth' });
    }, []);

    // Phase 3c: Debounced persistence (500ms) to reduce extension host overhead
    useEffect(() => {
        if (persistenceTimerRef.current) clearTimeout(persistenceTimerRef.current);
        persistenceTimerRef.current = setTimeout(() => {
            vscode.setState({
                messages: chat.messages,
                settings,
                sessions: chat.sessions,
                currentSessionId: chat.currentSessionId
            });
            persistenceTimerRef.current = null;
        }, 500);

        return () => {
            if (persistenceTimerRef.current) clearTimeout(persistenceTimerRef.current);
        };
    }, [chat.messages, settings, chat.sessions, chat.currentSessionId]);

    const triggerSparkles = useCallback(() => {
        setShowSparkles(true);
        setTimeout(() => setShowSparkles(false), 2000);
    }, [setShowSparkles]);

    const getHealthClass = useCallback(() => {
        if (garden.joyScore >= 90) return 'health-high';
        if (garden.joyScore < 60) return 'health-low';
        return '';
    }, [garden.joyScore]);

    const showToast = useCallback((message: string) => {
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
    }, [setToasts]);

    const getCurrentTime = useCallback(() => {
        return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }, []);

    const confirmClearSession = useCallback(() => {
        setMessages([]);
        setIsClearModalOpen(false);
        setToasts(prev => [...prev, {
            id: Date.now().toString(),
            message: "Session cleared with gratitude. ✨",
            type: 'success'
        }]);
        triggerSparkles();
    }, [setMessages, setIsClearModalOpen, setToasts, triggerSparkles]);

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

    const sendMessage = useCallback((text: string) => {
        const trimmedText = text.trim();
        if (!trimmedText) return;

        // Slash Commands
        if (trimmedText === '/clear') {
            confirmClearSession();
            return;
        }

        const currentTime = getCurrentTime();

        if (trimmedText === '/tidy') {
            setMessages(prev => [...prev, {
                role: 'user',
                text: trimmedText,
                timestamp: currentTime
            }]);
            vscode.postMessage({ type: 'requestTidy' });
            setMessages(prev => [...prev, {
                role: 'marie',
                text: "Tidying up your file... ✨",
                timestamp: currentTime
            }]);
            triggerSparkles();
            return;
        }

        if (trimmedText === '/commit') {
            const commitMsg = "Generate a joyful commit message for the staged changes.";
            setMessages(prev => [...prev, {
                role: 'user',
                text: "/commit",
                timestamp: currentTime
            }]);
            setMarieStatus('thinking');
            vscode.postMessage({ type: 'onMessage', value: commitMsg });
            return;
        }

        if (trimmedText === '/help') {
            setMessages(prev => [...prev, {
                role: 'user',
                text: trimmedText,
                timestamp: currentTime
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
            timestamp: currentTime
        }]);
        setMarieStatus('thinking');
        vscode.postMessage({ type: 'onMessage', value: trimmedText });
    }, [confirmClearSession, getCurrentTime, setMessages, setMarieStatus, triggerSparkles]);

    const handleStop = useCallback(() => {
        if (chat.marieStatus !== 'idle') {
            vscode.postMessage({ type: 'stop' });
            setMarieStatus('idle');
        }
    }, [chat.marieStatus, setMarieStatus]);

    const requestClearSession = useCallback(() => {
        if (chat.messages.length > 0) {
            setIsClearModalOpen(true);
        }
    }, [chat.messages.length, setIsClearModalOpen]);

    const handleSaveSettings = useCallback((newSettings: Settings) => {
        setSettings(newSettings);
        setIsSettingsOpen(false);
        vscode.postMessage({ type: 'updateSettings', value: newSettings });
    }, [setSettings, setIsSettingsOpen]);

    const handleLettingGoConfirm = useCallback(() => {
        if (chat.lettingGoFile) {
            vscode.postMessage({ type: 'confirmDelete', value: chat.lettingGoFile.fullPath });
            setLettingGoFile(null);
            triggerSparkles(); // Celebrate the release
        }
    }, [chat.lettingGoFile, setLettingGoFile, triggerSparkles]);

    const handleApprovalRespond = useCallback((requestId: string, approved: boolean) => {
        vscode.postMessage({
            type: 'toolApprovalResponse',
            value: { requestId, approved }
        });
        setApprovalRequest(null);
    }, [setApprovalRequest]);

    const createNewSession = useCallback(() => {
        vscode.postMessage({ type: 'newSession' });
        setIsSessionListOpen(false);
    }, [setIsSessionListOpen]);

    const switchSession = useCallback((id: string) => {
        vscode.postMessage({ type: 'loadSession', value: id });
        setIsSessionListOpen(false);
    }, [setIsSessionListOpen]);

    const removeSession = useCallback((id: string) => {
        vscode.postMessage({ type: 'deleteSession', value: id });
    }, []);

    const renameSession = useCallback((id: string, title: string) => {
        vscode.postMessage({ type: 'renameSession', value: { id, title } });
    }, []);

    const togglePinSession = useCallback((id: string) => {
        vscode.postMessage({ type: 'togglePinSession', value: id });
    }, []);

    const fetchModels = useCallback((provider: 'anthropic' | 'openrouter' | 'cerebras') => {
        setIsLoadingModels(true);
        vscode.postMessage({ type: 'fetchModels', provider });
    }, [setIsLoadingModels]);

    const stateOutput = useMemo(() => ({
        ...chat,
        settings,
        joyScore: garden.joyScore,
        projectHealth: garden.projectHealth,
        currentZone: garden.currentZone,
    }), [chat, settings, garden.joyScore, garden.projectHealth, garden.currentZone]);

    const uiOutput = useMemo(() => ({
        ...ui,
        setIsVitalityOpen,
        setIsSettingsOpen,
        setIsClearModalOpen,
        setIsSessionListOpen,
        setLettingGoFile,
        setSproutingFile,
        triggerSparkles,
        getHealthClass,
    }), [
        ui,
        setIsVitalityOpen,
        setIsSettingsOpen,
        setIsClearModalOpen,
        setIsSessionListOpen,
        setLettingGoFile,
        setSproutingFile,
        triggerSparkles,
        getHealthClass
    ]);

    const streamOutput = useMemo(() => ({
        ...stream,
        showProgressDetails: ui.showProgressDetails,
        approvalRequest: chat.approvalRequest,
        achievements: garden.achievements,
        passHistory: garden.passHistory,
        gardenMetrics: garden.gardenMetrics,
        lifecycleStage: garden.lifecycleStage,
        ritualComplete: garden.ritualComplete,
        setShowProgressDetails,
        setApprovalRequest,
        handleApprovalRespond
    }), [
        stream,
        ui.showProgressDetails,
        chat.approvalRequest,
        garden.achievements,
        garden.passHistory,
        garden.gardenMetrics,
        garden.lifecycleStage,
        garden.ritualComplete,
        setShowProgressDetails,
        setApprovalRequest,
        handleApprovalRespond
    ]);

    const actionsOutput = useMemo(() => ({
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
    }), [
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
        fetchModels
    ]);

    return {
        state: stateOutput,
        ui: uiOutput,
        stream: streamOutput,
        actions: actionsOutput,
    };
}
