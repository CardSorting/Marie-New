/**
 * Throttling logic for progress updates.
 *
 * This hook manages refs for throttled progress updates,
 * keeping the throttling state isolated from message handling.
 */

import { useRef, useCallback } from 'react';
import type { ProgressUpdatePayload } from '../../types';

/**
 * Return type for useThrottling hook.
 */
export interface ThrottlingState {
    /** Reference to buffered progress update */
    readonly progressBufferRef: React.MutableRefObject<ProgressUpdatePayload | null>;
    /** Reference to throttle timer */
    readonly progressTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
    /** Flush any pending progress update immediately */
    readonly flushPendingUpdate: () => void;
    /** Clear the throttle timer */
    readonly clearThrottleTimer: () => void;
}

/**
 * Hook for managing throttling state for progress updates.
 *
 * @returns Throttling state and control functions
 */
export function useThrottling(): ThrottlingState {
    // Refs for throttled progress updates
    const progressBufferRef = useRef<ProgressUpdatePayload | null>(null);
    const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    /**
     * Flush any pending progress update immediately.
     * Should be called when unmounting or when immediate update is needed.
     */
    const flushPendingUpdate = useCallback(() => {
        if (progressTimerRef.current) {
            clearTimeout(progressTimerRef.current);
            progressTimerRef.current = null;
        }
        // Note: The actual buffered update processing is handled by the caller
        // This just clears the timer to prevent delayed updates
    }, []);

    /**
     * Clear the throttle timer without processing pending updates.
     */
    const clearThrottleTimer = useCallback(() => {
        if (progressTimerRef.current) {
            clearTimeout(progressTimerRef.current);
            progressTimerRef.current = null;
        }
    }, []);

    return {
        progressBufferRef,
        progressTimerRef,
        flushPendingUpdate,
        clearThrottleTimer
    };
}
