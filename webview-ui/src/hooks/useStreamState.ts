import { useState, useCallback, useMemo } from 'react';
import type { SetStateAction } from 'react';
import type { StreamState, StreamStage, CheckpointPayload, ProgressObjective } from '../types';

/** Helper to resolve SetStateAction without `any` casting */
function resolveSetStateAction<T>(val: SetStateAction<T>, prev: T): T {
    return typeof val === 'function' ? (val as (prevState: T) => T)(prev) : val;
}

/** Initial stream state factory */
function createInitialStreamState(): StreamState {
    return {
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
    };
}

/**
 * Hook for managing stream/progress-related state.
 * Includes streaming status, progress tracking, objectives, checkpoints, and errors.
 */
export function useStreamState() {
    const [stream, setStream] = useState<StreamState>(createInitialStreamState());

    // --- Stream state setters ---
    const setStreamStage = useCallback((val: SetStateAction<StreamStage>) => {
        setStream(prev => ({ ...prev, streamStage: resolveSetStateAction(val, prev.streamStage) }));
    }, []);

    const setStreamStartedAt = useCallback((val: SetStateAction<number | null>) => {
        setStream(prev => ({ ...prev, streamStartedAt: resolveSetStateAction(val, prev.streamStartedAt) }));
    }, []);

    const setStepCount = useCallback((val: SetStateAction<number>) => {
        setStream(prev => ({ ...prev, stepCount: resolveSetStateAction(val, prev.stepCount) }));
    }, []);

    const setToolCount = useCallback((val: SetStateAction<number>) => {
        setStream(prev => ({ ...prev, toolCount: resolveSetStateAction(val, prev.toolCount) }));
    }, []);

    const setReasoning = useCallback((val: SetStateAction<string>) => {
        setStream(prev => ({ ...prev, reasoning: resolveSetStateAction(val, prev.reasoning) }));
    }, []);

    const setCurrentStepLabel = useCallback((val: SetStateAction<string>) => {
        setStream(prev => ({ ...prev, currentStepLabel: resolveSetStateAction(val, prev.currentStepLabel) }));
    }, []);

    const setTokenUsage = useCallback((val: SetStateAction<StreamState['tokenUsage']>) => {
        setStream(prev => ({ ...prev, tokenUsage: resolveSetStateAction(val, prev.tokenUsage) }));
    }, []);

    const setProgressObjectives = useCallback((val: SetStateAction<ProgressObjective[]>) => {
        setStream(prev => ({ ...prev, progressObjectives: resolveSetStateAction(val, prev.progressObjectives) }));
    }, []);

    const setActiveObjectiveId = useCallback((val: SetStateAction<string | undefined>) => {
        setStream(prev => ({ ...prev, activeObjectiveId: resolveSetStateAction(val, prev.activeObjectiveId) }));
    }, []);

    const setCompletionPercent = useCallback((val: SetStateAction<number>) => {
        setStream(prev => ({ ...prev, completionPercent: resolveSetStateAction(val, prev.completionPercent) }));
    }, []);

    const setProgressContext = useCallback((val: SetStateAction<string>) => {
        setStream(prev => ({ ...prev, progressContext: resolveSetStateAction(val, prev.progressContext) }));
    }, []);

    const setCheckpoint = useCallback((val: SetStateAction<CheckpointPayload | null>) => {
        setStream(prev => ({ ...prev, checkpoint: resolveSetStateAction(val, prev.checkpoint) }));
    }, []);

    const setRunError = useCallback((val: SetStateAction<string | null>) => {
        setStream(prev => ({ ...prev, runError: resolveSetStateAction(val, prev.runError) }));
    }, []);

    const setActiveFilePath = useCallback((val: SetStateAction<string | undefined>) => {
        setStream(prev => ({ ...prev, activeFilePath: resolveSetStateAction(val, prev.activeFilePath) }));
    }, []);

    // --- Computed setters object for effects ---
    const setters = useMemo(() => ({
        setStreamStage,
        setStreamStartedAt,
        setStepCount,
        setToolCount,
        setReasoning,
        setCurrentStepLabel,
        setTokenUsage,
        setProgressObjectives,
        setActiveObjectiveId,
        setCompletionPercent,
        setProgressContext,
        setCheckpoint,
        setRunError,
        setActiveFilePath,
    }), [
        setStreamStage,
        setStreamStartedAt,
        setStepCount,
        setToolCount,
        setReasoning,
        setCurrentStepLabel,
        setTokenUsage,
        setProgressObjectives,
        setActiveObjectiveId,
        setCompletionPercent,
        setProgressContext,
        setCheckpoint,
        setRunError,
        setActiveFilePath,
    ]);

    // --- State output for components ---
    const state = useMemo(() => stream, [stream]);

    return {
        state,
        setters,
    };
}

export type StreamStateAPI = ReturnType<typeof useStreamState>;
