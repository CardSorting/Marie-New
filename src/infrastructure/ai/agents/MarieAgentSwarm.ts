import { MarieCouncil } from "../council/MarieCouncil.js";
import { MarieStrategist } from "./MarieStrategist.js";
import { MarieAuditor } from "./MarieAuditor.js";
import { MarieQASRE } from "./MarieQASRE.js";
import { MarieISO9001 } from "./MarieISO9001.js";
import { MarieYOLO } from "./MarieYOLO.js";
import { MarieProgressTracker } from "../core/MarieProgressTracker.js";
import { ConfigService } from "../../config/ConfigService.js";

/**
 * Orchestrates parallel agent interactions.
 * Allows multiple agents to think and vote concurrently.
 */
export class MarieAgentSwarm {
    constructor(
        private council: MarieCouncil,
        private strategist: MarieStrategist,
        private auditor: MarieAuditor,
        private qasre: MarieQASRE,
        private iso9001: MarieISO9001,
        private yolo: MarieYOLO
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
        // Quantum Isolation: Deep clone snapshot to prevent parallel mutation leaks
        const snapshotRaw = this.council.getSnapshot();
        const snapshot = JSON.parse(JSON.stringify(snapshotRaw));
        const activeFile = snapshot.recentFiles[snapshot.recentFiles.length - 1];
        if (activeFile && (snapshot.errorHotspots[activeFile] || 0) > 2) {
            this.council.registerVote('Auditor', 'DEBUG', `Predictive Shield: Hotspot detected in ${activeFile}`, 2.0);
        }

        // 2. Parallel Execution: Strategist, Auditor, Pre-Fetch, Neuro-Critique
        // We fire ALL of them at once. "Quantum" Parallelism.
        await Promise.all([
            // Strategist: Race-to-Consensus
            this.runStrategistEvaluation(turnErrorCount, true),

            // Founder Agent: Decisive trajectory shaping
            this.runYOLOEvaluation(tracker, messages),

            // Auditor: Deep Verification
            this.runAuditorEvaluation(tracker),

            // Pre-Fetch: Speculative Context Loading
            this.runSpeculativePreFetch(tracker, messages),

            // Neuro-Critique: Logic Consistency Check
            this.runNeuroCritique(tracker),

            // QASRE: Quality Assurance + Sanity Check
            this.runQASREEvaluation(tracker, messages),

            // ISO9001: Readiness Check
            this.runISO9001Evaluation(tracker, messages),

            // Wiring Integrity: Deep Heuristic (Parallel)
            this.runWiringIntegrityCheck(tracker),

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
        const lastVeto = this.council.blackboard.read('lastVeto');
        if (lastVeto) {
            this.council.registerVote('Strategist', 'DEBUG', `Recovery mode: addressing previous veto: ${lastVeto.substring(0, 50)}...`, 1.5);
            // Clear once ack'd by vote
            this.council.blackboard.write('lastVeto', '');
        }

        const confidence = highConfidence ? 2.0 : 1.0;
        this.strategist.assessTurn(errorCount);
        const strategy = this.council.getStrategy();
        this.council.registerVote('Strategist', strategy, 'Race Consensus Boost', confidence);
    }

    /**
     * Founder Agent (MarieYOLO): pushes momentum while respecting structural risk.
     */
    private async runYOLOEvaluation(tracker: MarieProgressTracker, messages: any[]): Promise<void> {
        if (!ConfigService.isYoloEnabled()) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `⚙️ YOLO DISABLED: Founder policy disabled by config.`,
                elapsedMs: tracker.elapsedMs()
            });
            return;
        }

        const snapshot = this.council.getSnapshot();
        const hotspotCount = Object.values(snapshot.errorHotspots || {}).filter(c => (c as number) > 0).length;
        const profile = ConfigService.getYoloProfile();
        const aggression = ConfigService.getYoloAggression();
        const maxRequiredActions = ConfigService.getYoloMaxRequiredActions();

        const decision = await this.yolo.evaluate(messages, this.council.getReadinessContext(), {
            flowState: snapshot.flowState,
            successStreak: snapshot.successStreak,
            totalErrors: this.council.getErrorCount(),
            hotspotCount,
            profile,
            aggression,
            maxRequiredActions
        });

        let strategy = decision.strategy;
        let confidence = decision.confidence;
        let dampened = false;
        let dampenReason: string | undefined;

        const highRisk = snapshot.flowState < 35 || this.council.getErrorCount() > 8 || hotspotCount > 4 || this.council.getEntropy() >= 100;
        const healthyMomentum = snapshot.flowState >= 65 && snapshot.successStreak >= 2 && hotspotCount <= 2;
        const inPanicCoolDown = this.council.isInCoolDown();

        if (profile === 'recovery') {
            confidence = Math.max(0.8, confidence * 0.85);
            if (strategy === 'HYPE') strategy = 'DEBUG';
        } else if (profile === 'demo_day' && !highRisk) {
            confidence = Math.min(2.5, confidence + 0.15);
        }

        if (decision.structuralUncertainty) {
            strategy = strategy === 'RESEARCH' ? 'RESEARCH' : 'DEBUG';
            confidence = Math.min(confidence, 1.3);
            dampened = true;
            dampenReason = 'structural uncertainty';
        }

        if (highRisk || inPanicCoolDown) {
            strategy = strategy === 'HYPE' ? 'DEBUG' : strategy;
            confidence = Math.max(0.8, confidence * 0.75);
            dampened = true;
            dampenReason = inPanicCoolDown ? 'panic cooldown active' : 'high risk rails active';
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `🛡️ YOLO DAMPENED: Risk rails active (flow=${snapshot.flowState}, hotspots=${hotspotCount}).`,
                elapsedMs: tracker.elapsedMs()
            });
        } else if (healthyMomentum && (strategy === 'EXECUTE' || strategy === 'HYPE')) {
            confidence = Math.min(2.5, confidence + 0.25);
        }

        if (decision.isContinueDirective && !highRisk && (strategy === 'EXECUTE' || strategy === 'HYPE')) {
            confidence = Math.min(2.5, confidence + 0.15);
        }

        if (decision.stopCondition === 'structural_uncertainty') {
            strategy = strategy === 'RESEARCH' ? 'RESEARCH' : 'DEBUG';
            confidence = Math.min(confidence, 1.25);
        }

        const reason = `${decision.reason}${decision.isContinueDirective ? ' | continue-immediately honored' : ''}`;
        this.council.registerVote('YOLO', strategy, reason, confidence);
        this.council.recordYoloDecision({
            profile: decision.profile,
            strategy,
            confidence,
            urgency: decision.urgency,
            dampened,
            dampenReason,
            structuralUncertainty: decision.structuralUncertainty,
            requiredActions: decision.requiredActions,
            blockedBy: decision.blockedBy,
            stopCondition: decision.stopCondition,
            timestamp: Date.now()
        });

        if (decision.requiredActions.length > 0) {
            this.council.blackboard.write('yolo:requiredActions', decision.requiredActions);
        }
        if (decision.blockedBy.length > 0) {
            this.council.blackboard.write('yolo:blockedBy', decision.blockedBy);
        }

        tracker.emitEvent({
            type: 'reasoning',
            runId: tracker.getRun().runId,
            text: `⚡ YOLO DECISION: ${strategy} @ ${confidence.toFixed(2)} (${decision.urgency}, profile=${decision.profile})`,
            elapsedMs: tracker.elapsedMs()
        });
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

    /**
     * Phase 11: QA + Sanity Evaluation (Parallel)
     */
    private async runQASREEvaluation(tracker: MarieProgressTracker, messages: any[]): Promise<void> {
        const snapshot = this.council.getSnapshot();
        const wasModified = Array.isArray((snapshot as any).writtenFiles)
            ? (snapshot as any).writtenFiles.length > 0
            : false;
        if (wasModified || snapshot.flowState > 50 || snapshot.successStreak > 2) {
            const context = this.council.getRecentChangesSummary();
            const evaluation = await this.qasre.evaluate(messages, context);

            if (evaluation && !evaluation.includes("No action recommended")) {
                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: `🧹 QASRE SANITY GUARD: ${evaluation.split('\n')[0]}`,
                    elapsedMs: tracker.elapsedMs()
                });

                // QASRE Veto: If risk is high, force DEBUG mode
                if (evaluation.includes("RISK: HIGH") || evaluation.includes("CRITICAL")) {
                    this.council.registerVote('QASRE', 'DEBUG', `QASRE VETO: High Risk Detected.`, 2.5);
                    this.council.setMood('DOUBT');
                    this.council.blackboard.write('lastVeto', evaluation);
                } else {
                    this.council.registerVote('QASRE', 'DEBUG', `QASRE: ${evaluation.substring(0, 100)}`, 1.2);
                }
            }
        }
    }

    /**
     * Phase 11: ISO9001 Readiness Evaluation (Parallel)
     */
    private async runISO9001Evaluation(tracker: MarieProgressTracker, messages: any[]): Promise<void> {
        const snapshot = this.council.getSnapshot();
        // Trigger ISO check when nearing completion or after any file modification
        const wasModified = Array.from(snapshot.writtenFiles).length > 0;
        if (wasModified || snapshot.flowState < 40 || tracker.getRun().objectives.every(o => o.status === 'completed')) {
            const context = this.council.getReadinessContext();
            const verification = await this.iso9001.verifyReadiness(messages, context);

            if (verification) {
                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: `🧠 ISO9001 READINESS: ${verification.split('\n')[0]}`,
                    elapsedMs: tracker.elapsedMs()
                });

                if (verification.includes("Stop Signal: YES")) {
                    this.council.registerVote('ISO9001', 'HYPE', 'ISO9001: Work is stable. Stop Signal: YES.', 2.0);
                    this.council.setMood('STABLE');
                } else if (verification.includes("Stop Signal: NO") || verification.includes("Build Risk: High")) {
                    this.council.registerVote('ISO9001', 'DEBUG', 'ISO9001: Readiness check failed or risk detected.', 2.0);
                    this.council.setMood('CAUTIOUS');
                }
            }
        }
    }

    /**
     * Phase 18: Lightweight Wiring Integrity Check
     */
    private async runWiringIntegrityCheck(tracker: MarieProgressTracker): Promise<void> {
        const snapshot = this.council.getSnapshot();
        const writtenFiles = Array.from((snapshot as any).writtenFiles || []);

        for (const file of writtenFiles as string[]) {
            // Placeholder for deep wiring check
            // In a real turn, the agent itself would have run grep/find
            // but here we can add a check if we suspect broken glue.
            if (file.endsWith('.ts') && !file.includes('index.ts')) {
                // If it's a new component, we check if it's referenced
                const exports = this.council.blackboard.read(`exports:${file}`);
                if (exports && !this.council.blackboard.read(`referenced:${file}`)) {
                    this.council.recordWiringAlert(`Potential loose end: ${file} has exports but no references found.`);
                }
            }
        }
    }
}
