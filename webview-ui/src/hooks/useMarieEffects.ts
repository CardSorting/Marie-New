/**
 * Hook for handling VS Code extension messages using separated concerns.
 *
 * This hook orchestrates the effects system by composing smaller, focused hooks:
 * - useThrottling: Manages progress update throttling state
 * - useHandlerContext: Composes handler context from setters/actions
 * - useMessageListener: Sets up the message event listener
 *
 * Each concern is isolated in its own module for better maintainability.
 *
 * @example
 * ```tsx
 * const { setMessages, setStatus, ... } = useMarieState();
 * const { triggerSparkles, showToast } = useMarieActions();
 *
 * useMarieEffects(
 *   { setMessages, setStatus, ... },  // setters
 *   { triggerSparkles, showToast, confirmClearSession }  // actions
 * );
 * ```
 */

import { useMemo } from 'react';

import { createHandlerRegistry } from './messageHandlers';
import type { HandlerContext } from './messageHandlers';

// Import separated concerns
import {
    useThrottling,
    useHandlerContext,
    useMessageListener,
    type MarieSetters,
    type MarieActions
} from './effects';

// Re-export types for backward compatibility
export type { HandlerContext, MarieSetters, MarieActions };

/**
 * Hook for handling VS Code extension messages.
 *
 * This is the main orchestrator that wires together:
 * 1. Throttling state management (useThrottling)
 * 2. Handler context composition (useHandlerContext)
 * 3. Message event listening (useMessageListener)
 *
 * @param setters - State setter functions from useMarie
 * @param actions - Action callbacks from useMarie
 */
export function useMarieEffects(
    setters: MarieSetters,
    actions: MarieActions
): void {
    // Manage throttling state for progress updates
    const { progressBufferRef, progressTimerRef } = useThrottling();

    // Compose handler context with memoization
    const handlerContext = useHandlerContext(setters, actions);

    // Create handler registry with throttling support
    const handlerRegistry = useMemo(() =>
        createHandlerRegistry(progressBufferRef, progressTimerRef),
        [progressBufferRef, progressTimerRef]
    );

    // Set up message event listener
    useMessageListener({
        registry: handlerRegistry,
        context: handlerContext
    });
}

export default useMarieEffects;
