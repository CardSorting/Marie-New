import { MarieCallbacks, MarieStreamEvent, RunTelemetry, ObjectiveStatus, ProgressObjective } from "../../../domain/marie/MarieTypes";

export class MarieProgressTracker {
    constructor(
        private callbacks: MarieCallbacks | undefined,
        private run: RunTelemetry
    ) { }

    public getRun(): RunTelemetry {
        return this.run;
    }

    public emitEvent(event: MarieStreamEvent) {
        this.callbacks?.onEvent?.(event);
    }

    public setObjectiveStatus(objectiveId: string, status: ObjectiveStatus, context?: string) {
        const objective = this.run.objectives.find(o => o.id === objectiveId);
        if (!objective) return;
        objective.status = status;
        if (context) objective.context = context;
    }

    public setObjectiveEvidence(objectiveId: string, evidence: string) {
        const objective = this.run.objectives.find(o => o.id === objectiveId);
        if (objective) objective.verificationEvidence = evidence;
    }

    public getPendingObjectives(): ProgressObjective[] {
        return this.run.objectives.filter(o => o.status !== 'completed' && o.status !== 'skipped');
    }

    public recordAchievement(achievement: string) {
        if (!this.run.achieved.includes(achievement)) {
            this.run.achieved.push(achievement);
        }
    }

    public recordToolUsage(toolName: string) {
        this.run.tools++;
        if (!this.run.toolUsage) {
            this.run.toolUsage = {};
        }
        this.run.toolUsage[toolName] = (this.run.toolUsage[toolName] || 0) + 1;
    }

    public recordFileChange(file: string, added: number, removed: number) {
        if (!this.run.codeStats) {
            this.run.codeStats = { modifiedFiles: {} };
        }
        if (!this.run.codeStats.modifiedFiles[file]) {
            this.run.codeStats.modifiedFiles[file] = { added: 0, removed: 0 };
        }
        this.run.codeStats.modifiedFiles[file].added += added;
        this.run.codeStats.modifiedFiles[file].removed += removed;
    }

    public recordHeuristicFix(toolName: string) {
        if (!this.run.heuristicFixes) this.run.heuristicFixes = [];
        const msg = `Heuristic repair for ${toolName} ✨`;
        if (!this.run.heuristicFixes.includes(msg)) {
            this.run.heuristicFixes.push(msg);
            this.emitProgressUpdate(msg);
        }
    }

    private updateDebounceTimer: NodeJS.Timeout | null = null;
    private pendingUpdate: boolean = false;

    public emitStream(chunk: string) {
        this.callbacks?.onStream?.(chunk);
    }

    public emitProgressUpdate(context?: string) {
        if (context) {
            this.run.currentContext = context;
        }

        if (this.updateDebounceTimer) {
            this.pendingUpdate = true;
            return;
        }

        this.internalEmitProgress();
        this.updateDebounceTimer = setTimeout(() => {
            this.updateDebounceTimer = null;
            if (this.pendingUpdate) {
                this.pendingUpdate = false;
                this.internalEmitProgress();
            }
        }, 150); // 150ms debounce for UI stability
    }

    private internalEmitProgress() {
        const completed = this.run.objectives.filter(o => o.status === 'completed').length;
        const completionPercent = this.run.objectives.length > 0
            ? Math.round((completed / this.run.objectives.length) * 100)
            : 0;

        this.emitEvent({
            type: 'progress_update',
            runId: this.run.runId,
            completionPercent,
            activeObjectiveId: this.run.activeObjectiveId,
            objectives: this.run.objectives.map(o => ({ ...o })),
            achieved: [...this.run.achieved],
            waitingForApproval: this.run.waitingForApproval,
            context: this.run.currentContext,
            lifecycleStage: this.run.lifecycleStage,
            ritualComplete: this.run.ritualComplete,
            activeFilePath: this.run.activeFilePath,
            currentPass: this.run.currentPass,
            totalPasses: this.run.totalPasses,
            passFocus: this.run.passFocus,
            isResuming: this.run.isResuming,
            passHistory: this.run.passHistory ? [...this.run.passHistory] : undefined,
            metrics: this.run.metrics ? { ...this.run.metrics } : undefined,
            heuristicFixes: this.run.heuristicFixes ? [...this.run.heuristicFixes] : undefined,
            councilSnapshot: this.run.councilSnapshot,
            elapsedMs: Date.now() - this.run.startedAt,
        });
    }

    public flush() {
        if (this.updateDebounceTimer) {
            clearTimeout(this.updateDebounceTimer);
            this.updateDebounceTimer = null;
        }
        this.pendingUpdate = false;
        this.internalEmitProgress();
    }

    public emitPassTransition(currentPass: number, totalPasses: number, passFocus: string) {
        this.run.currentPass = currentPass;
        this.run.totalPasses = totalPasses;
        this.run.passFocus = passFocus;
        this.emitEvent({
            type: 'pass_transition',
            runId: this.run.runId,
            currentPass,
            totalPasses,
            passFocus,
            elapsedMs: this.elapsedMs()
        });
        this.emitProgressUpdate();
    }

    public elapsedMs(): number {
        return Date.now() - this.run.startedAt;
    }
}
