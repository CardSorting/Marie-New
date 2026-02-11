import { useState, useCallback, useMemo } from 'react';
import type { SetStateAction } from 'react';
import type {
    MessageType,
    MarieStatus,
    ToastType,
    ChatState,
    Settings,
    ApprovalRequestPayload,
} from '../types';
import { vscode } from '../utils/vscode';

/** Helper to resolve SetStateAction without `any` casting */
function resolveSetStateAction<T>(val: SetStateAction<T>, prev: T): T {
    return typeof val === 'function' ? (val as (prevState: T) => T)(prev) : val;
}

/** Initial settings with defaults */
const defaultSettings: Settings = {
    aiProvider: 'anthropic',
    model: 'claude-3-5-sonnet-20241022'
};

/** Initial chat state factory */
function createInitialChatState(persisted: {
    messages?: MessageType[];
    sessions?: ChatState['sessions'];
    currentSessionId?: string | null;
}): Omit<ChatState, 'settings' | 'approvalRequest'> {
    return {
        messages: persisted.messages ?? [],
        marieStatus: 'idle',
        toasts: [],
        sessions: persisted.sessions ?? [],
        currentSessionId: persisted.currentSessionId ?? null,
        activeFile: 'No active file',
        lettingGoFile: null,
        sproutingFile: null,
        availableModels: [],
        isLoadingModels: false,
    };
}

/**
 * Hook for managing chat-related state.
 * Includes messages, sessions, status, toasts, file operations, models, and approval requests.
 */
export function useChatState() {
    // Load initial state from VS Code persistence
    const persisted = vscode.getState<{
        messages?: MessageType[];
        sessions?: ChatState['sessions'];
        currentSessionId?: string | null;
        settings?: Settings;
    }>() ?? {};

    // Main chat state (excludes settings and approvalRequest for cleaner separation)
    const [chat, setChat] = useState(createInitialChatState(persisted));

    // Settings stored separately for persistence clarity
    const [settings, setSettingsState] = useState<Settings>(persisted.settings ?? defaultSettings);

    // Approval request stored separately for UI/modal handling
    const [approvalRequest, setApprovalRequestState] = useState<ApprovalRequestPayload | null>(null);

    // --- Chat state setters ---
    const setMessages = useCallback((val: SetStateAction<MessageType[]>) => {
        setChat(prev => {
            const next = resolveSetStateAction(val, prev.messages);
            return { ...prev, messages: Array.isArray(next) ? next : [] };
        });
    }, []);

    const setMarieStatus = useCallback((val: SetStateAction<MarieStatus>) => {
        setChat(prev => ({ ...prev, marieStatus: resolveSetStateAction(val, prev.marieStatus) }));
    }, []);

    const setToasts = useCallback((val: SetStateAction<ToastType[]>) => {
        setChat(prev => ({ ...prev, toasts: resolveSetStateAction(val, prev.toasts) }));
    }, []);

    const setSessions = useCallback((val: SetStateAction<ChatState['sessions']>) => {
        setChat(prev => {
            const next = resolveSetStateAction(val, prev.sessions);
            return { ...prev, sessions: Array.isArray(next) ? next : [] };
        });
    }, []);

    const setCurrentSessionId = useCallback((val: SetStateAction<string | null>) => {
        setChat(prev => ({ ...prev, currentSessionId: resolveSetStateAction(val, prev.currentSessionId) }));
    }, []);

    const setActiveFile = useCallback((val: SetStateAction<string>) => {
        setChat(prev => ({ ...prev, activeFile: resolveSetStateAction(val, prev.activeFile) }));
    }, []);

    const setLettingGoFile = useCallback((val: SetStateAction<{ fullPath: string; fileName?: string; lines?: number } | null>) => {
        setChat(prev => ({ ...prev, lettingGoFile: resolveSetStateAction(val, prev.lettingGoFile) }));
    }, []);

    const setSproutingFile = useCallback((val: SetStateAction<{ fileName: string; suggestedPath?: string } | null>) => {
        setChat(prev => ({ ...prev, sproutingFile: resolveSetStateAction(val, prev.sproutingFile) }));
    }, []);

    const setAvailableModels = useCallback((val: SetStateAction<{ id: string; name: string }[]>) => {
        setChat(prev => ({ ...prev, availableModels: resolveSetStateAction(val, prev.availableModels) }));
    }, []);

    const setIsLoadingModels = useCallback((val: SetStateAction<boolean>) => {
        setChat(prev => ({ ...prev, isLoadingModels: resolveSetStateAction(val, prev.isLoadingModels) }));
    }, []);

    const setSettings = useCallback((val: SetStateAction<Settings>) => {
        setSettingsState(prev => resolveSetStateAction(val, prev));
    }, []);

    const setApprovalRequest = useCallback((val: SetStateAction<ApprovalRequestPayload | null>) => {
        setApprovalRequestState(prev => resolveSetStateAction(val, prev));
    }, []);

    // --- Computed setters object for effects ---
    const setters = useMemo(() => ({
        setMessages,
        setMarieStatus,
        setToasts,
        setSessions,
        setCurrentSessionId,
        setActiveFile,
        setLettingGoFile,
        setSproutingFile,
        setAvailableModels,
        setIsLoadingModels,
        setSettings,
        setApprovalRequest,
    }), [
        setMessages,
        setMarieStatus,
        setToasts,
        setSessions,
        setCurrentSessionId,
        setActiveFile,
        setLettingGoFile,
        setSproutingFile,
        setAvailableModels,
        setIsLoadingModels,
        setSettings,
        setApprovalRequest,
    ]);

    // --- State output for components ---
    const state = useMemo(() => ({
        ...chat,
        settings,
        approvalRequest,
    }), [chat, settings, approvalRequest]);

    return {
        state,
        setters,
    };
}

export type ChatStateAPI = ReturnType<typeof useChatState>;
