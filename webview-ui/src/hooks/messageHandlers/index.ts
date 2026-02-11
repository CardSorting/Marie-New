import type { HandlerContext } from './types';
import {
    handleOnResponse,
    handleOnStreamUpdate,
    handleOnSessionLoaded,
    handleOnToolCall,
    handleOnToolDelta
} from './chatHandlers';
import {
    handleOnSettings,
    handleOnSessionsList
} from './sessionHandlers';
import {
    handleOnRunStart,
    handleOnRunComplete,
    handleOnStageChange,
    handleOnStepUpdate,
    handleOnReasoningUpdate,
    handleOnUsageUpdate,
    handleOnRunError,
    createProgressUpdateHandler,
    handleOnCheckpointState,
    handleOnRunState
} from './streamHandlers';
import {
    handleOnJoyScore,
    handleOnProjectHealth,
    handleOnRitualUpdate
} from './gardenHandlers';
import {
    handleOnActiveFile,
    handleRequestLettingGo,
    handleOnNewFile
} from './fileHandlers';
import {
    handleOnToast,
    handleTriggerClear
} from './uiHandlers';
import {
    handleOnModels,
    handleOnApprovalRequest
} from './modelApprovalHandlers';

/**
 * Message handler function type.
 * All handlers receive the message value and handler context.
 */
type MessageHandlerFn = (message: { value: unknown }, ctx: HandlerContext) => void;

/**
 * Registry mapping message types to their handlers.
 * This declarative approach makes it easy to add new message types.
 */
export interface HandlerRegistry {
    [messageType: string]: MessageHandlerFn | undefined;
}

/**
 * Creates a handler registry with all message handlers configured.
 * Progress update handler is created with refs for throttling.
 */
export function createHandlerRegistry(
    progressBufferRef: React.MutableRefObject<import('../../types').ProgressUpdatePayload | null>,
    progressTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>
): HandlerRegistry {
    const handleOnProgressUpdate = createProgressUpdateHandler(progressBufferRef, progressTimerRef);

    return {
        // Chat message handlers
        onResponse: handleOnResponse as MessageHandlerFn,
        onStreamUpdate: handleOnStreamUpdate as MessageHandlerFn,
        onSessionLoaded: handleOnSessionLoaded as MessageHandlerFn,
        onToolCall: handleOnToolCall as MessageHandlerFn,
        onToolDelta: handleOnToolDelta as MessageHandlerFn,

        // Session/settings handlers
        onSettings: handleOnSettings as MessageHandlerFn,
        onSessionsList: handleOnSessionsList as MessageHandlerFn,

        // Stream/progress handlers
        onRunStart: handleOnRunStart as MessageHandlerFn,
        onRunComplete: handleOnRunComplete as MessageHandlerFn,
        onStageChange: handleOnStageChange as MessageHandlerFn,
        onStepUpdate: handleOnStepUpdate as MessageHandlerFn,
        onReasoningUpdate: handleOnReasoningUpdate as MessageHandlerFn,
        onUsageUpdate: handleOnUsageUpdate as MessageHandlerFn,
        onRunError: handleOnRunError as MessageHandlerFn,
        onProgressUpdate: handleOnProgressUpdate as MessageHandlerFn,
        onCheckpointState: handleOnCheckpointState as MessageHandlerFn,
        onRunState: handleOnRunState as MessageHandlerFn,

        // Garden/joy handlers
        onJoyScore: handleOnJoyScore as MessageHandlerFn,
        onProjectHealth: handleOnProjectHealth as MessageHandlerFn,
        onRitualUpdate: handleOnRitualUpdate as MessageHandlerFn,

        // File/tidying handlers
        onActiveFile: handleOnActiveFile as MessageHandlerFn,
        requestLettingGo: handleRequestLettingGo as MessageHandlerFn,
        onNewFile: handleOnNewFile as MessageHandlerFn,

        // UI handlers
        onToast: handleOnToast as MessageHandlerFn,
        triggerClear: handleTriggerClear as MessageHandlerFn,

        // Model/approval handlers
        onModels: handleOnModels as MessageHandlerFn,
        onApprovalRequest: handleOnApprovalRequest as MessageHandlerFn
    };
}

// Re-export all types and handlers for testing and advanced use cases
export * from './types';
export * from './chatHandlers';
export * from './sessionHandlers';
export * from './streamHandlers';
export * from './gardenHandlers';
export * from './fileHandlers';
export * from './uiHandlers';
export * from './modelApprovalHandlers';
