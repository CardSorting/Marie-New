import { useCallback, useMemo, useRef } from 'react';
import type { SetStateAction } from 'react';
import type { Settings, MessageType, ToastType } from '../types';
import { vscode } from '../utils/vscode';

/** Dependencies needed for actions */
interface ActionDeps {
    // State values
    messages: MessageType[];
    marieStatus: 'idle' | 'thinking' | 'responding' | 'error';
    lettingGoFile: { fullPath: string; fileName?: string; lines?: number } | null;

    // Setters
    setMessages: (val: SetStateAction<MessageType[]>) => void;
    setMarieStatus: (val: SetStateAction<'idle' | 'thinking' | 'responding' | 'error'>) => void;
    setToasts: (val: SetStateAction<ToastType[]>) => void;
    setIsClearModalOpen: (val: SetStateAction<boolean>) => void;
    setIsSettingsOpen: (val: SetStateAction<boolean>) => void;
    setIsSessionListOpen: (val: SetStateAction<boolean>) => void;
    setSettings: (val: SetStateAction<Settings>) => void;
    setLettingGoFile: (val: SetStateAction<{ fullPath: string; fileName?: string; lines?: number } | null>) => void;
    setApprovalRequest: (val: SetStateAction<{ requestId: string; toolName: string; toolInput: unknown; reasoning?: string; activeObjective?: string; diff?: { old: string; new: string } } | null>) => void;
    setIsLoadingModels: (val: SetStateAction<boolean>) => void;

    // Actions
    triggerSparkles: () => void;
}

/**
 * Hook for managing all Marie actions.
 * Includes message sending, session management, settings, and utility actions.
 */
export function useMarieActions(deps: ActionDeps) {
    const {
        messages,
        marieStatus,
        lettingGoFile,
        setMessages,
        setMarieStatus,
        setToasts,
        setIsClearModalOpen,
        setIsSettingsOpen,
        setIsSessionListOpen,
        setSettings,
        setLettingGoFile,
        setApprovalRequest,
        setIsLoadingModels,
        triggerSparkles,
    } = deps;

    // Toast timer ref
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // --- Utility functions ---
    const getCurrentTime = useCallback(() => {
        return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }, []);

    // --- Toast system ---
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

    // --- Core actions ---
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

    const sendMessage = useCallback((text: string) => {
        const trimmedText = text.trim();
        if (!trimmedText) return;

        const currentTime = getCurrentTime();

        // Slash Commands
        if (trimmedText === '/clear') {
            confirmClearSession();
            return;
        }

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
    }, [setMessages, setMarieStatus, triggerSparkles, confirmClearSession, getCurrentTime]);

    const handleStop = useCallback(() => {
        if (marieStatus !== 'idle') {
            vscode.postMessage({ type: 'stop' });
            setMarieStatus('idle');
        }
    }, [marieStatus, setMarieStatus]);

    const requestClearSession = useCallback(() => {
        if (messages.length > 0) {
            setIsClearModalOpen(true);
        }
    }, [messages.length, setIsClearModalOpen]);

    const handleSaveSettings = useCallback((newSettings: Settings) => {
        setSettings(newSettings);
        setIsSettingsOpen(false);
        vscode.postMessage({ type: 'updateSettings', value: newSettings });
    }, [setSettings, setIsSettingsOpen]);

    const handleLettingGoConfirm = useCallback(() => {
        if (lettingGoFile) {
            vscode.postMessage({ type: 'confirmDelete', value: lettingGoFile.fullPath });
            setLettingGoFile(null);
            triggerSparkles();
        }
    }, [lettingGoFile, setLettingGoFile, triggerSparkles]);

    const handleApprovalRespond = useCallback((requestId: string, approved: boolean) => {
        vscode.postMessage({
            type: 'toolApprovalResponse',
            value: { requestId, approved }
        });
        setApprovalRequest(null);
    }, [setApprovalRequest]);

    // --- Session actions ---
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

    // --- Model actions ---
    const fetchModels = useCallback((provider: 'anthropic' | 'openrouter' | 'cerebras') => {
        setIsLoadingModels(true);
        vscode.postMessage({ type: 'fetchModels', provider });
    }, [setIsLoadingModels]);

    // --- Computed actions object ---
    const actions = useMemo(() => ({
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
        handleApprovalRespond,
        showToast,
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
        fetchModels,
        handleApprovalRespond,
        showToast,
    ]);

    return actions;
}

export type MarieActions = ReturnType<typeof useMarieActions>;
