import { useEffect, useMemo, useRef } from 'react';
import { useChatState } from './useChatState';
import { useGardenState } from './useGardenState';
import { useStreamState } from './useStreamState';
import { useUIState } from './useUIState';
import { useMarieActions } from './useMarieActions';
import { useMarieEffects } from './useMarieEffects';
import { vscode } from '../utils/vscode';

/**
 * Main Marie hook - orchestrates state, actions, and effects.
 *
 * This hook composes smaller, focused hooks for separation of concerns:
 * - useChatState: Messages, sessions, settings, models, approval requests
 * - useGardenState: Joy score, health, lifecycle, achievements
 * - useStreamState: Stream progress, objectives, checkpoints
 * - useUIState: Modal visibility, sparkles, UI toggles
 * - useMarieActions: Message sending, session management, utilities
 * - useMarieEffects: VS Code message handling
 */
export function useMarie() {
    // --- State hooks ---
    const ui = useUIState();
    const chat = useChatState();
    const garden = useGardenState();
    const stream = useStreamState();

    // --- Actions (depends on state values) ---
    const actions = useMarieActions({
        messages: chat.state.messages,
        marieStatus: chat.state.marieStatus,
        lettingGoFile: chat.state.lettingGoFile,
        setMessages: chat.setters.setMessages,
        setMarieStatus: chat.setters.setMarieStatus,
        setToasts: chat.setters.setToasts,
        setIsClearModalOpen: ui.setters.setIsClearModalOpen,
        setIsSettingsOpen: ui.setters.setIsSettingsOpen,
        setIsSessionListOpen: ui.setters.setIsSessionListOpen,
        setSettings: chat.setters.setSettings,
        setLettingGoFile: chat.setters.setLettingGoFile,
        setApprovalRequest: chat.setters.setApprovalRequest,
        setIsLoadingModels: chat.setters.setIsLoadingModels,
        triggerSparkles: ui.actions.triggerSparkles,
    });

    // --- Persistence timer ref ---
    const persistenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // --- Effects ---

    // Initial array validation - defer state update to avoid sync setState in effect
    useEffect(() => {
        if (!Array.isArray(chat.state.messages)) {
            requestAnimationFrame(() => chat.setters.setMessages([]));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chat.state.messages]);

    // Check project health on wake up
    useEffect(() => {
        vscode.postMessage({ type: 'getProjectHealth' });
    }, []);

    // Debounced persistence (500ms) to reduce extension host overhead
    useEffect(() => {
        if (persistenceTimerRef.current) clearTimeout(persistenceTimerRef.current);
        persistenceTimerRef.current = setTimeout(() => {
            // STABILITY: Deep-clean state to ensure JSON-serializable for VS Code bridge
            const stateToPersist = {
                messages: chat.state.messages,
                settings: chat.state.settings,
                sessions: chat.state.sessions,
                currentSessionId: chat.state.currentSessionId,
                stream: stream.state // Consolidated persistence to prevent race conditions
            };

            const sanitizeForPersistence = (obj: any): any => {
                const seen = new WeakSet();
                const MAX_DEPTH = 5; // Slightly shallower for safety
                const MAX_MSG_HISTORY = 100; // Cap persistent history per session

                const internalSanitize = (val: any, depth: number): any => {
                    if (depth > MAX_DEPTH) return undefined;
                    if (val === null || val === undefined) return val;

                    const type = typeof val;
                    if (type === "string" || type === "number" || type === "boolean") return val;
                    if (type !== "object") return undefined;

                    // Circularity check
                    if (seen.has(val)) return undefined;
                    seen.add(val);

                    if (Array.isArray(val)) {
                        // Limit array persistence for extreme cases
                        const cap = depth === 1 && Array.isArray(val) && val.length > MAX_MSG_HISTORY ? MAX_MSG_HISTORY : 200;
                        return val.slice(0, cap).map(item => internalSanitize(item, depth + 1));
                    }

                    const sanitized: any = {};
                    let keys = Object.keys(val);
                    // Prevent huge objects from crashing the bridge
                    if (keys.length > 100) keys = keys.slice(0, 100);

                    for (const key of keys) {
                        if (key.startsWith('$$') || (key.startsWith('_') && key !== '_id')) continue;
                        sanitized[key] = internalSanitize(val[key], depth + 1);
                    }
                    return sanitized;
                };

                try {
                    return internalSanitize(obj, 0);
                } catch (e) {
                    console.warn("[useMarie] Persistence sanitization failed", e);
                    return {};
                }
            };

            const sanitized = sanitizeForPersistence(stateToPersist);

            // Final safety check: if sanitized state is somehow still massive, don't persist it
            // as it might crash the webview-host bridge (IPC limit)
            const serializedLength = JSON.stringify(sanitized).length;
            if (serializedLength > 800000) { // ~800KB limit for VS Code persistence safety
                console.warn("[useMarie] State too large to persist safely:", serializedLength);
                // Maybe persist only settings and session metadata in extreme cases?
                vscode.setState({
                    settings: chat.state.settings,
                    sessions: chat.state.sessions,
                    currentSessionId: chat.state.currentSessionId,
                    _warning: "History too large for persistence"
                });
            } else {
                vscode.setState(sanitized);
            }

            persistenceTimerRef.current = null;
        }, 500);

        return () => {
            if (persistenceTimerRef.current) clearTimeout(persistenceTimerRef.current);
        };
    }, [chat.state.messages, chat.state.settings, chat.state.sessions, chat.state.currentSessionId, stream.state]);

    // Message effects (VS Code integration)
    useMarieEffects(
        {
            // Chat setters
            setMessages: chat.setters.setMessages,
            setMarieStatus: chat.setters.setMarieStatus,
            setSettings: chat.setters.setSettings,
            setSessions: chat.setters.setSessions,
            setCurrentSessionId: chat.setters.setCurrentSessionId,
            setActiveFile: chat.setters.setActiveFile,
            setLettingGoFile: chat.setters.setLettingGoFile,
            setSproutingFile: chat.setters.setSproutingFile,
            setAvailableModels: chat.setters.setAvailableModels,
            setIsLoadingModels: chat.setters.setIsLoadingModels,
            setApprovalRequest: chat.setters.setApprovalRequest,

            // Garden setters
            setCurrentZone: garden.setters.setCurrentZone,
            setJoyScore: garden.setters.setJoyScore,
            setProjectHealth: garden.setters.setProjectHealth,
            setAchievements: garden.setters.setAchievements,
            setLifecycleStage: garden.setters.setLifecycleStage,
            setRitualComplete: garden.setters.setRitualComplete,
            setPassHistory: garden.setters.setPassHistory,
            setGardenMetrics: garden.setters.setGardenMetrics,

            // Stream setters
            setStreamStage: stream.setters.setStreamStage,
            setCurrentStepLabel: stream.setters.setCurrentStepLabel,
            setStreamStartedAt: stream.setters.setStreamStartedAt,
            setStepCount: stream.setters.setStepCount,
            setToolCount: stream.setters.setToolCount,
            setReasoning: stream.setters.setReasoning,
            setTokenUsage: stream.setters.setTokenUsage,
            setProgressObjectives: stream.setters.setProgressObjectives,
            setActiveObjectiveId: stream.setters.setActiveObjectiveId,
            setCompletionPercent: stream.setters.setCompletionPercent,
            setProgressContext: stream.setters.setProgressContext,
            setCheckpoint: stream.setters.setCheckpoint,
            setRunError: stream.setters.setRunError,
            setActiveFilePath: stream.setters.setActiveFilePath,
            setCurrentPass: stream.setters.setCurrentPass,
            setTotalPasses: stream.setters.setTotalPasses,
            setPassFocus: stream.setters.setPassFocus,
        },
        {
            triggerSparkles: ui.actions.triggerSparkles,
            showToast: actions.showToast,
            confirmClearSession: actions.confirmClearSession,
        }
    );

    // --- Output objects for components ---

    // Health class helper
    const getHealthClass = useMemo(() => {
        if (garden.state.joyScore >= 90) return 'health-high';
        if (garden.state.joyScore < 60) return 'health-low';
        return '';
    }, [garden.state.joyScore]);

    // State output - matches original App.tsx expectations
    const stateOutput = useMemo(() => ({
        ...chat.state,
        joyScore: garden.state.joyScore,
        projectHealth: garden.state.projectHealth,
        currentZone: garden.state.currentZone,
    }), [chat.state, garden.state.joyScore, garden.state.projectHealth, garden.state.currentZone]);

    // UI output - includes modal states and helpers
    // Note: sproutingFile and lettingGoFile are included for backward compatibility
    const uiOutput = useMemo(() => ({
        ...ui.state,
        sproutingFile: chat.state.sproutingFile,
        lettingGoFile: chat.state.lettingGoFile,
        setIsVitalityOpen: ui.setters.setIsVitalityOpen,
        setIsSettingsOpen: ui.setters.setIsSettingsOpen,
        setIsClearModalOpen: ui.setters.setIsClearModalOpen,
        setIsSessionListOpen: ui.setters.setIsSessionListOpen,
        setLettingGoFile: chat.setters.setLettingGoFile,
        setSproutingFile: chat.setters.setSproutingFile,
        triggerSparkles: ui.actions.triggerSparkles,
        getHealthClass: () => getHealthClass,
    }), [
        ui.state,
        chat.state.sproutingFile,
        chat.state.lettingGoFile,
        ui.setters.setIsVitalityOpen,
        ui.setters.setIsSettingsOpen,
        ui.setters.setIsClearModalOpen,
        ui.setters.setIsSessionListOpen,
        chat.setters.setLettingGoFile,
        chat.setters.setSproutingFile,
        ui.actions.triggerSparkles,
        getHealthClass,
    ]);

    // Stream output - includes garden data needed by LiveActivityArea
    const streamOutput = useMemo(() => ({
        ...stream.state,
        showProgressDetails: ui.state.showProgressDetails,
        approvalRequest: chat.state.approvalRequest,
        achievements: garden.state.achievements,
        passHistory: garden.state.passHistory,
        gardenMetrics: garden.state.gardenMetrics,
        lifecycleStage: garden.state.lifecycleStage,
        ritualComplete: garden.state.ritualComplete,
        currentPass: stream.state.currentPass,
        totalPasses: stream.state.totalPasses,
        passFocus: stream.state.passFocus,
        setShowProgressDetails: ui.setters.setShowProgressDetails,
        setApprovalRequest: chat.setters.setApprovalRequest,
        handleApprovalRespond: actions.handleApprovalRespond,
    }), [
        stream.state,
        ui.state.showProgressDetails,
        chat.state.approvalRequest,
        garden.state.achievements,
        garden.state.passHistory,
        garden.state.gardenMetrics,
        garden.state.lifecycleStage,
        garden.state.ritualComplete,
        ui.setters.setShowProgressDetails,
        chat.setters.setApprovalRequest,
        actions.handleApprovalRespond,
    ]);

    return {
        state: stateOutput,
        ui: uiOutput,
        stream: streamOutput,
        actions,
    };
}
