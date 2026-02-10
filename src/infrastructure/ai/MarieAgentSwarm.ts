import { MarieCouncil } from "./MarieCouncil";
import { MarieStrategist } from "./MarieStrategist";
import { MarieAuditor } from "./MarieAuditor";
import { MarieProgressTracker } from "./MarieProgressTracker";

/**
 * Orchestrates parallel agent interactions.
 * Allows multiple agents to think and vote concurrently.
 */
export class MarieAgentSwarm {
    constructor(
        private council: MarieCouncil,
        private strategist: MarieStrategist,
        private auditor: MarieAuditor
    ) { }

    /**
     * Executes high-velocity parallel reasoning turn with Race-to-Consensus and Entropy pivots.
     */
    public async evaluateSwarm(tracker: MarieProgressTracker, turnErrorCount: number, messages: any[]): Promise<void> {
        tracker.emitEvent({
            type: 'reasoning',
            runId: tracker.getRun().runId,
            text: "🧠 SWARM SYNTHESIS: Engaging high-frequency parallel reasoning...",
            elapsedMs: tracker.elapsedMs()
        });

        const startTime = Date.now();

        // 1. Predictive Error Shielding (Phase 8)
        const snapshot = this.council.getSnapshot();
        const activeFile = snapshot.recentFiles[snapshot.recentFiles.length - 1];
        if (activeFile && (snapshot.errorHotspots[activeFile] || 0) > 2) {
            this.council.registerVote('Auditor', 'DEBUG', `Predictive Shield: Hotspot detected in ${activeFile}`, 2.0);
        }

        // 2. Race-to-Consensus (Phase 8) + Swarm Entropy Tracking (Phase 9)
        await Promise.race([
            this.runStrategistEvaluation(turnErrorCount, true),
            new Promise(resolve => setTimeout(resolve, 2000))
        ]);

        // 3. Phase 10: Semantic Cross-Examination & Intuition Pulse
        const intuition = activeFile ? this.council.getIntuition(activeFile) : [];
        if (intuition.length > 0) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `🧠 INTUITION PULSE: Recalling patterns for ${activeFile}: ${intuition.join(', ')}`,
                elapsedMs: tracker.elapsedMs()
            });
        }

        // Background: Deep verification, neuro-critique, and entropy check
        Promise.all([
            this.runAuditorEvaluation(tracker),
            this.runSpeculativePreFetch(tracker, messages),
            this.runNeuroCritique(tracker)
        ]).then(async () => {
            const entropy = this.council.getEntropy();
            if (entropy >= 100) {
                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: "🌪️ HIGH SWARM ENTROPY: Disagreement detected. Forcing RESEARCH reset...",
                    elapsedMs: tracker.elapsedMs()
                });
                this.council.registerVote('Strategist', 'RESEARCH', 'Entropy Guard: Consensus is fractured.', 2.0);
            } else if (entropy > 50) {
                this.council.setMood('FRICTION');
            } else if (this.council.getSuccessStreak() > 10) {
                this.council.setMood('EUPHORIA');
            }
        });

        const duration = Date.now() - startTime;
        tracker.emitEvent({
            type: 'reasoning',
            runId: tracker.getRun().runId,
            text: `⚡ SWARM SYNC: Reasoning synchronized in ${duration}ms.`,
            elapsedMs: tracker.elapsedMs()
        });
    }

    /**
     * Shotgun Debugging (Phase 9): Injects a burst of context-harvesting tools.
     */
    public async runShotgunRecovery(tracker: MarieProgressTracker, file: string): Promise<any[]> {
        tracker.emitEvent({
            type: 'reasoning',
            runId: tracker.getRun().runId,
            text: `🔫 SHOTGUN RECOVERY: Firing parallel diagnostic burst for ${file}...`,
            elapsedMs: tracker.elapsedMs()
        });

        return [
            { name: 'read_file', input: { path: file } },
            { name: 'get_file_diagnostics', input: { path: file } },
            { name: 'grep_search', input: { query: "TODO|FIXME|ERROR|LINT", searchPath: file } }
        ];
    }

    private async runStrategistEvaluation(errorCount: number, highConfidence: boolean = false): Promise<void> {
        const confidence = highConfidence ? 2.0 : 1.0;
        this.strategist.assessTurn(errorCount);
        const strategy = this.council.getStrategy();
        this.council.registerVote('Strategist', strategy, 'Race Consensus Boost', confidence);
    }

    private async runAuditorEvaluation(tracker: MarieProgressTracker): Promise<void> {
        const snapshot = this.council.getSnapshot();
        if (snapshot.flowState < 40) {
            this.council.registerVote('Auditor', 'DEBUG', 'Flow state low. Auditor recommends careful verification.');
        } else if (snapshot.successStreak > 5) {
            this.council.registerVote('Auditor', 'EXECUTE', 'Momentum is stable. Auditor approves continued execution.');
        }
    }

    private async runSpeculativePreFetch(tracker: MarieProgressTracker, messages: any[]): Promise<void> {
        const lastMsg = messages[messages.length - 1];
        if (!lastMsg || typeof lastMsg.content !== 'string') return;

        const filePathRegex = /(?:src\/[\w\/\-\.]+\.\w+)/g;
        const mentions = lastMsg.content.match(filePathRegex) || [];
        const candidates = mentions.filter((f: string) => !this.council.hasRecentlyRead(f)).slice(0, 2);

        if (candidates.length > 0) {
            candidates.forEach((f: string) => this.council.recordFileContext(f));
        }
    }

    /**
     * Phase 10: Neuro-Critique
     * Agents analyze the 'reason' fields of other agents to find logical inconsistencies.
     */
    private async runNeuroCritique(tracker: MarieProgressTracker): Promise<void> {
        const snapshot = this.council.getSnapshot();
        const lastVote = (snapshot as any).lastVote;

        if (lastVote && lastVote.includes('Strategist') && lastVote.includes('Race Consensus')) {
            // Auditor critiques the high-velocity rush
            if (snapshot.flowState < 50 || snapshot.errorHotspots[snapshot.recentFiles[snapshot.recentFiles.length - 1]] > 0) {
                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: "🧐 NEURO-CRITIQUE: Auditor flags risky rush. Recommending DOUBT calibration...",
                    elapsedMs: tracker.elapsedMs()
                });
                this.council.setMood('DOUBT');
                this.council.registerVote('Auditor', 'DEBUG', 'Critique: Velocity too high for current hotspot density.', 1.5);
            }
        }
    }
}
