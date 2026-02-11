import { MarieCouncil } from "../council/MarieCouncil";
import { MarieStrategist } from "./MarieStrategist";
import { MarieAuditor } from "./MarieAuditor";
import { MarieProgressTracker } from "../core/MarieProgressTracker";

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

        // 1. Predictive Error Shielding (Phase 8) - Sync Check
        const snapshot = this.council.getSnapshot();
        const activeFile = snapshot.recentFiles[snapshot.recentFiles.length - 1];
        if (activeFile && (snapshot.errorHotspots[activeFile] || 0) > 2) {
            this.council.registerVote('Auditor', 'DEBUG', `Predictive Shield: Hotspot detected in ${activeFile}`, 2.0);
        }

        // 2. Parallel Execution: Strategist, Auditor, Pre-Fetch, Neuro-Critique
        // We fire ALL of them at once. "Quantum" Parallelism.
        await Promise.all([
            // Strategist: Race-to-Consensus
            this.runStrategistEvaluation(turnErrorCount, true),

            // Auditor: Deep Verification
            this.runAuditorEvaluation(tracker),

            // Pre-Fetch: Speculative Context Loading
            this.runSpeculativePreFetch(tracker, messages),

            // Neuro-Critique: Logic Consistency Check
            this.runNeuroCritique(tracker),

            // Intuition Pulse (Async)
            (async () => {
                const intuition = activeFile ? this.council.getIntuition(activeFile) : [];
                if (intuition.length > 0) {
                    tracker.emitEvent({
                        type: 'reasoning',
                        runId: tracker.getRun().runId,
                        text: `🧠 INTUITION PULSE: Recalling patterns for ${activeFile}: ${intuition.join(', ')}`,
                        elapsedMs: tracker.elapsedMs()
                    });
                }
            })()
        ]).then(() => {
            // Post-Resolution: Check Entropy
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
        const candidates = new Set<string>();
        const filePathRegex = /(?:src\/[\w\/\-\.]+\.\w+)/g;

        // 1. Scan Last Message
        const lastMsg = messages[messages.length - 1];
        if (lastMsg && typeof lastMsg.content === 'string') {
            const mentions = lastMsg.content.match(filePathRegex) || [];
            mentions.forEach((m: string) => candidates.add(m));
        }

        // 2. Scan Active Objective (Pass 4 Enhancement)
        const activeObjective = tracker.getRun().objectives.find((o: any) => o.status === 'in_progress');
        if (activeObjective) {
            const objMentions = activeObjective.label.match(filePathRegex) || [];
            objMentions.forEach((m: string) => candidates.add(m));
        }

        // 3. Filter & Exec
        const uniqueCandidates = Array.from(candidates)
            .filter(f => !this.council.hasRecentlyRead(f))
            .slice(0, 3); // Cap at 3 to avoid flooding

        if (uniqueCandidates.length > 0) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `🔮 SPECULATIVE PRE-FETCH: Warming context for: ${uniqueCandidates.join(', ')}`,
                elapsedMs: tracker.elapsedMs()
            });
            // Record in parallel
            await Promise.all(uniqueCandidates.map(f => this.council.recordFileContext(f)));
        }
    }

    /**
     * Phase 10: Neuro-Critique (Async & Intelligent)
     * Agents analyze the 'reason' fields of other agents to find logical inconsistencies.
     * NOW POWERED BY: Background LLM "Ghost Critic"
     */
    private async runNeuroCritique(tracker: MarieProgressTracker, messages?: any[]): Promise<void> {
        const snapshot = this.council.getSnapshot();

        // 1. Sync Check: Velocity vs Risk
        const lastVote = (snapshot as any).lastVote;
        if (lastVote && lastVote.includes('Strategist') && lastVote.includes('Race Consensus')) {
            if (snapshot.flowState < 50 || snapshot.errorHotspots[snapshot.recentFiles[snapshot.recentFiles.length - 1]] > 0) {
                // Keep the heuristic as a fast guard rail
                this.council.registerVote('Auditor', 'DEBUG', 'Critique: Velocity too high for current hotspot density.', 1.5);
            }
        }

        // 2. Async Check: Ghost Critic (LLM based)
        // Only run if we have messages context and flow isn't perfect
        if (messages && messages.length > 2 && snapshot.flowState < 90) {
            const critique = await this.auditor.quickCritique(messages);
            if (critique) {
                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: `🧐 GHOST CRITIC: "${critique}"`,
                    elapsedMs: tracker.elapsedMs()
                });
                this.council.registerVote('Auditor', 'DEBUG', `Ghost Critic: ${critique}`, 2.0);
                this.council.setMood('DOUBT');

                // Active Self-Healing: Persist critique for the next turn
                this.council.blackboard.write('activeCritique', critique);
            }
        }
    }
}
