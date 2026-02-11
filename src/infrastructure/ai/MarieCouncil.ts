import { MarieMemoryStore, PersistentSwarmMemory } from "../services/MarieMemoryStore";

export interface ToolExecution {
    name: string;
    durationMs: number;
    success: boolean;
    timestamp: number;
    filePath?: string;
}

/**
 * Represents the collective mental state of the Marie Swarm.
 * Allows agents (Engine, Strategist, Auditor) to vote on execution strategy.
 */
export type CouncilStrategy = 'EXECUTE' | 'RESEARCH' | 'DEBUG' | 'PANIC' | 'HYPE';
export type CouncilMood = 'AGGRESSIVE' | 'CAUTIOUS' | 'INQUISITIVE' | 'ZEN' | 'EUPHORIA' | 'DOUBT' | 'FRICTION' | 'STABLE' | 'FLUIDITY' | 'HESITATION';
export type ErrorCategory = 'SYNTAX' | 'NOT_FOUND' | 'PERMISSION' | 'LOGIC' | 'TIMEOUT' | 'UNKNOWN';

export interface CouncilVote {
    agent: 'Engine' | 'Strategist' | 'Auditor';
    strategy: CouncilStrategy;
    reason: string;
    timestamp: number;
}

export interface HiveMemory {
    lastActiveFile?: string;
    errorHotspots: Record<string, number>;
    totalErrorCount: number; // O(1) tracking
    errorMessages: Record<string, string[]>; // Last N error messages per file
    flowState: number; // 0-100 velocity score
    recentFiles: string[]; // Last N files read/viewed
    toolHistory: string[]; // Ordered tool call names for loop detection
    toolExecutions: ToolExecution[]; // Rich execution records with duration + success
    successStreak: number; // Current consecutive success count (combo from Council's perspective)
    shakyResponseDensity: number; // 0-1 score indicating how often the model fails constraints
}



export interface BlackboardRoutine {
    name: string;
    data: Record<string, any>;
    updatedAt: number;
}

export interface Blackboard {
    notes: Record<string, any>;
    routines: Map<string, BlackboardRoutine>;
    write(key: string, value: any): void;
    read(key: string): any;
    clear(key: string): void;
    writeRoutine(name: string, data: Record<string, any>): void;
    getRoutine(name: string): BlackboardRoutine | undefined;
}

export class MarieCouncil {
    private votes: CouncilVote[] = [];
    private currentStrategy: CouncilStrategy = 'EXECUTE';
    private currentMood: CouncilMood = 'AGGRESSIVE';
    private strategyHistory: { strategy: CouncilStrategy, reason: string, timestamp: number }[] = [];
    private memory: HiveMemory = {
        errorHotspots: {},
        totalErrorCount: 0,
        errorMessages: {},
        flowState: 50,
        recentFiles: [],
        toolHistory: [],
        toolExecutions: [],
        successStreak: 0,
        shakyResponseDensity: 0
    };
    private entropyScore: number = 0; // 0-100 score of agent disagreement
    private ghostSnapshots: Map<string, string> = new Map(); // file -> content snapshots
    private recoveryPatterns: Map<string, { failedTool: string, recoveryTool: string, count: number }> = new Map();
    private strategyStats: Record<string, { attempts: number, successes: number }> = {};
    private lastFailureKey: string | null = null; // Tracks last error for recovery detection
    private panicRecoveryTurns: number = 0; // Cool-down counter after PANIC recovery
    private lastToolTimestamp: number = Date.now();
    private moodHistory: CouncilMood[] = ['AGGRESSIVE']; // Track mood transitions
    private comboPeak: number = 0; // Highest combo ever reached in this run
    private agentWeights: Record<string, number> = { 'Strategist': 2.0, 'Auditor': 1.5, 'Engine': 1.0 };
    private intuition: Map<string, string[]> = new Map(); // file -> logic patterns
    public blackboard: Blackboard;

    // Snapshot caching to reduce deep copy overhead
    private cachedSnapshot: any = null;
    private snapshotTimestamp: number = 0;
    private readonly SNAPSHOT_CACHE_TTL = 100; // milliseconds

    constructor() {
        // Load long-term memory
        const persistent = MarieMemoryStore.load();
        for (const p of persistent.recoveryPatterns) {
            const key = `${p.failedTool}:${p.recoveryTool}`; // Temporary key for initial load
            this.recoveryPatterns.set(key, p);
        }
        this.strategyStats = persistent.strategyStats || {};

        this.blackboard = {
            notes: {},
            routines: new Map(),
            write: (k, v) => { this.blackboard.notes[k] = v; },
            read: (k) => this.blackboard.notes[k],
            clear: (k) => { delete this.blackboard.notes[k]; },
            writeRoutine: (name, data) => {
                this.blackboard.routines.set(name, { name, data, updatedAt: Date.now() });
            },
            getRoutine: (name) => this.blackboard.routines.get(name)
        };
    }

    // ── Consensus Voting ──

    /**
     * Registers a vote from an agent with optional confidence weighting.
     * Uses composite weighted consensus: Strategist > Auditor > Engine.
     */
    public registerVote(agent: 'Engine' | 'Strategist' | 'Auditor', strategy: CouncilStrategy, reason: string, confidence: number = 1.0) {
        this.votes.push({
            agent,
            strategy,
            reason,
            timestamp: Date.now(),
            confidence // Note: Adding confidence to the vote record
        } as any);

        // Cap votes to prevent unbounded growth (increased from 20 to 50 for better historical context)
        if (this.votes.length > 50) {
            this.votes = this.votes.slice(-50);
        }

        // Consensus Logic: Check recent votes (last 3) with staleness weighting
        const now = Date.now();
        const STALENESS_WINDOW = 30000; // 30s — votes older than this lose weight
        const recentVotes = this.votes.slice(-3);
        const strategyCounts: Record<string, number> = {};
        for (const v of recentVotes) {
            // Base weight: Use adaptive agentWeights
            let baseWeight = this.agentWeights[v.agent] || 1.0;

            // Apply vote-specific confidence
            baseWeight *= (v as any).confidence || 1.0;

            // Adaptive Strategy Weighting
            const stats = this.strategyStats[v.strategy];
            if (stats && stats.attempts > 3) {
                const successRate = stats.successes / stats.attempts;
                if (successRate > 0.7) baseWeight *= 1.2;
                else if (successRate < 0.3) baseWeight *= 0.8;
            }

            const age = now - v.timestamp;
            const freshnessMultiplier = age > STALENESS_WINDOW ? 0.5 : 1.0;
            strategyCounts[v.strategy] = (strategyCounts[v.strategy] || 0) + (baseWeight * freshnessMultiplier);
        }

        // Fast-Path: If any agent votes with confidence > 1.5 (High), consider it "Soft Consensus"
        const topVote = recentVotes[recentVotes.length - 1];
        if (topVote && (topVote as any).confidence >= 1.8) {
            this.setStrategy(topVote.strategy, `Race Consensus: ${topVote.agent} high-confidence override.`);
            return;
        }

        // Otherwise find weighted winner
        let winningStrategy = strategy;
        let maxWeight = 0;
        for (const [s, w] of Object.entries(strategyCounts)) {
            if (w > maxWeight) {
                maxWeight = w;
                winningStrategy = s as CouncilStrategy;
            }
        }

        this.setStrategy(winningStrategy, `Consensus: ${agent} voted ${strategy} — "${reason}"`);
        this.calculateEntropy();
    }

    /**
     * Calculates swarm entropy (disagreement) among recent votes.
     * High entropy = agents are suggesting different modes (e.g. EXECUTE vs DEBUG vs RESEARCH).
     */
    private calculateEntropy() {
        const recentVotes = this.votes.slice(-3);
        if (recentVotes.length < 3) {
            this.entropyScore = 0;
            return;
        }

        const uniqueStrategies = new Set(recentVotes.map(v => v.strategy)).size;
        // Entropy Score: 1 strategy = 0, 2 = 50, 3 = 100
        this.entropyScore = (uniqueStrategies - 1) * 50;

        if (this.entropyScore >= 100) {
            this.blackboard.write('highEntropyDetected', true);
            this.setMood('CAUTIOUS');
        } else {
            this.blackboard.clear('highEntropyDetected');
        }
    }

    public getEntropy(): number {
        return this.entropyScore;
    }

    /**
     * Proactive State Snapshotting: Saves content for fast reverts.
     */
    public takeGhostSnapshot(file: string, content: string) {
        this.ghostSnapshots.set(file, content);
        // Evict oldest snapshots to prevent holding MB of stale file contents
        if (this.ghostSnapshots.size > 10) {
            const oldest = this.ghostSnapshots.keys().next().value;
            if (oldest) this.ghostSnapshots.delete(oldest);
        }
    }

    public getGhostSnapshot(file: string): string | undefined {
        return this.ghostSnapshots.get(file);
    }

    /**
     * Collective Intuition: Stores logic patterns for files to guide future swarm turns.
     */
    public recordIntuition(file: string, pattern: string) {
        const patterns = this.intuition.get(file) || [];
        if (!patterns.includes(pattern)) {
            patterns.push(pattern);
            this.intuition.set(file, patterns.slice(-5)); // Keep last 5 intuitions
        }
        this.blackboard.write('hiveIntuition', Array.from(this.intuition.entries()));
    }

    public getIntuition(file: string): string[] {
        return this.intuition.get(file) || [];
    }

    public setMood(mood: CouncilMood) {
        if (this.currentMood !== mood) {
            this.moodHistory.push(mood);
            if (this.moodHistory.length > 10) {
                this.moodHistory = this.moodHistory.slice(-10);
            }
            this.currentMood = mood;
            this.blackboard.write('moodHistory', [...this.moodHistory]);

            // Phase 6: Mood Drift Analysis
            // If mood is oscillating between AGGRESSIVE and CAUTIOUS too quickly, it's a drift.
            if (this.moodHistory.length >= 4) {
                const last4 = this.moodHistory.slice(-4);
                const isOscillating = last4[0] === last4[2] && last4[1] === last4[3] && last4[0] !== last4[1];
                if (isOscillating) {
                    this.blackboard.write('moodDriftDetected', true);
                }
            }
        }
    }

    public getMood(): CouncilMood {
        return this.currentMood;
    }

    public getMoodColor(): string {
        switch (this.currentMood) {
            case 'AGGRESSIVE': return '#FF4500'; // OrangeRed
            case 'CAUTIOUS': return '#32CD32'; // LimeGreen
            case 'INQUISITIVE': return '#1E90FF'; // DodgerBlue
            case 'ZEN': return '#00FFFF'; // Cyan
            case 'EUPHORIA': return '#FFD700'; // Gold
            case 'DOUBT': return '#808080'; // Gray
            case 'FRICTION': return '#8B0000'; // DarkRed
            case 'STABLE': return '#98FB98'; // PaleGreen
            case 'FLUIDITY': return '#00FF7F'; // SpringGreen
            case 'HESITATION': return '#DAA520'; // GoldenRod
            default: return '#FFFFFF';
        }
    }

    /**
     * Phase 11: Real-time Cadence Tracking.
     * Detects if the AI is "flowing" or "hesitating" during stream generation.
     */
    public trackStreamCadence(tokenDuration: number, isTool: boolean) {
        if (tokenDuration > 500) {
            this.updateFlowState(-1);
            if (this.currentMood !== 'DOUBT') this.setMood('HESITATION');
        } else if (tokenDuration < 50 && isTool) {
            this.updateFlowState(2);
            this.setMood('FLUIDITY');
        }
    }

    public getMemory(): HiveMemory {
        return this.memory;
    }

    public updateMemory(update: Partial<HiveMemory>) {
        this.memory = { ...this.memory, ...update };
    }

    // ── Tool History Tracking ──

    /**
     * Records a tool call name for loop/stall detection.
     */
    public recordToolCall(name: string) {
        this.memory.toolHistory.push(name);
        this.lastToolTimestamp = Date.now();
        // Keep last 20 for pattern analysis
        if (this.memory.toolHistory.length > 20) {
            this.memory.toolHistory = this.memory.toolHistory.slice(-20);
        }
    }

    /**
     * Records a rich tool execution with duration, success, and optional file path.
     */
    public recordToolExecution(name: string, durationMs: number, success: boolean, filePath?: string) {
        const execution: ToolExecution = {
            name,
            durationMs,
            success,
            timestamp: Date.now(),
            filePath
        };
        this.memory.toolExecutions.push(execution);
        // Increased limit from 30 to 100 for better performance analysis
        if (this.memory.toolExecutions.length > 100) {
            this.memory.toolExecutions = this.memory.toolExecutions.slice(-100);
        }

        // Recovery detection: if this succeeded and we had a recent failure on same file
        if (success && this.lastFailureKey && filePath) {
            this.recordRecovery(this.lastFailureKey, name);
            this.lastFailureKey = null;
        }
        if (!success && filePath) {
            this.lastFailureKey = `${name}:${filePath}`;
        }

        // Cool-down counter decrement
        if (this.panicRecoveryTurns > 0) {
            this.panicRecoveryTurns--;
        }
    }

    public getToolHistory(): string[] {
        return this.memory.toolHistory;
    }

    public getToolExecutions(): ToolExecution[] {
        return this.memory.toolExecutions;
    }

    /**
     * Returns average tool execution duration in ms (last 10 tools).
     */
    public getAverageToolSpeed(): number {
        const recent = this.memory.toolExecutions.slice(-10);
        if (recent.length === 0) return 0;
        return Math.round(recent.reduce((sum, t) => sum + t.durationMs, 0) / recent.length);
    }

    // ── Error Hotspot Tracking (with Message Memory) ──

    /**
     * Records an error against a specific file, storing error messages for diagnostic context.
     */
    public recordError(file: string, message: string, toolName?: string) {
        this.memory.errorHotspots[file] = (this.memory.errorHotspots[file] || 0) + 1;
        this.memory.totalErrorCount++; // O(1) increment

        // Store last 3 error messages per file for diagnostic context
        if (!this.memory.errorMessages[file]) {
            this.memory.errorMessages[file] = [];
        }
        this.memory.errorMessages[file].push(message.substring(0, 200)); // Truncate to save memory
        if (this.memory.errorMessages[file].length > 3) {
            this.memory.errorMessages[file] = this.memory.errorMessages[file].slice(-3);
        }

        // Error Taxonomy: classify and store on blackboard
        const category = this.classifyError(message);
        this.blackboard.writeRoutine('lastError', {
            file, message: message.substring(0, 200), category, toolName: toolName || 'unknown',
            timestamp: Date.now()
        });

        // Track failure key for recovery detection
        if (toolName) {
            this.lastFailureKey = `${toolName}:${file}`;
        }

        // Reset success streak on error
        this.memory.successStreak = 0;
        this.blackboard.write('lastErrorSummary', `${file}: ${message.substring(0, 100)}`);
    }

    /**
     * Gets the error count for a specific file.
     */
    public getErrorCount(file: string): number {
        return this.memory.errorHotspots[file] || 0;
    }

    /**
     * Gets the stored error messages for a specific file.
     */
    public getErrorMessages(file: string): string[] {
        return this.memory.errorMessages[file] || [];
    }

    // ── Success & Quality Tracking ──

    /**
     * Records a successful tool execution in the Council's awareness.
     */
    public recordSuccess() {
        this.memory.successStreak++;
        if (this.memory.successStreak > this.comboPeak) {
            this.comboPeak = this.memory.successStreak;
            this.blackboard.write('comboPeak', this.comboPeak);
        }
        this.blackboard.write('comboStreak', this.memory.successStreak);
    }

    /**
     * Gets the current success streak.
     */
    public getSuccessStreak(): number {
        return this.memory.successStreak;
    }
    /**
     * Records a "shaky" response (e.g. malformed JSON, missing blocks).
     * Increases density, which may trigger a CAUTIOUS mood shift.
     */
    public recordShakyResponse() {
        // Simple moving average: (current * 0.7) + (1 * 0.3)
        this.memory.shakyResponseDensity = (this.memory.shakyResponseDensity * 0.7) + 0.3;

        if (this.memory.shakyResponseDensity > 0.5 && this.currentMood !== 'CAUTIOUS') {
            this.registerVote('Auditor', 'DEBUG', 'High shaky response density. AI model is struggling with constraints.');
            this.setMood('CAUTIOUS');
        }

        this.blackboard.write('shakyDensity', Math.round(this.memory.shakyResponseDensity * 100));
    }

    /**
     * Records a high-quality, perfectly formed response.
     * Decays the shaky response density.
     */
    public recordQualityResponse() {
        this.memory.shakyResponseDensity *= 0.8;
        this.blackboard.write('shakyDensity', Math.round(this.memory.shakyResponseDensity * 100));
    }

    // ── Dynamic Flow State ──

    /**
     * Adjusts the flow state by a velocity-weighted delta, clamped to 0-100.
     * Positive delta = success momentum (inertia: slower gain when already high).
     * Negative delta = friction (spiraling: faster drop when already low).
     */
    public updateFlowState(delta: number) {
        const current = this.memory.flowState;
        let adjustedDelta = delta;

        if (delta > 0) {
            // Inertia: diminishing returns when flow is already high
            // At flow 90, gains are halved. At flow 50, gains are full.
            const inertiaFactor = 1 - (current / 200); // 0.5 at 100, 0.75 at 50, 1.0 at 0
            adjustedDelta = Math.round(delta * Math.max(0.3, inertiaFactor));
        } else if (delta < 0) {
            // Spiraling: losses accelerate when flow is already low
            // At flow 20, losses are 1.4x. At flow 80, losses are 0.6x.
            const spiralFactor = 1 + ((50 - current) / 100); // 1.3 at 20, 0.7 at 80
            adjustedDelta = Math.round(delta * Math.max(0.5, Math.min(1.5, spiralFactor)));
        }

        this.memory.flowState = Math.max(0, Math.min(100, current + adjustedDelta));
    }

    public getFlowState(): number {
        return this.memory.flowState;
    }

    /**
     * Decays flow state if no tool calls have happened recently.
     * Called by the Engine at the start of each turn to detect staleness.
     */
    public decayFlowIfStale() {
        const elapsed = Date.now() - this.lastToolTimestamp;
        const intervals = Math.floor(elapsed / 30000); // 30s intervals
        if (intervals > 0) {
            const decay = intervals * 5;
            this.updateFlowState(-decay);
        }
    }

    // ── Adaptive Thresholds ──

    /**
     * Returns a dynamic error threshold based on the current mood.
     * AGGRESSIVE = higher tolerance, CAUTIOUS = lower tolerance.
     */
    public getAdaptiveErrorThreshold(): number {
        switch (this.currentMood) {
            case 'AGGRESSIVE': return 5;
            case 'CAUTIOUS': return 2;
            case 'INQUISITIVE': return 3;
            case 'ZEN': return 4;
            default: return 3;
        }
    }

    // ── Blackboard File Context ──

    /**
     * Records that a file was recently read/viewed.
     */
    public recordFileContext(filePath: string) {
        this.memory.lastActiveFile = filePath;
        // Deduplicate and keep last 10
        this.memory.recentFiles = this.memory.recentFiles.filter(f => f !== filePath);
        this.memory.recentFiles.push(filePath);
        if (this.memory.recentFiles.length > 10) {
            this.memory.recentFiles = this.memory.recentFiles.slice(-10);
        }
        this.blackboard.write('lastFile', filePath);
    }

    /**
     * Returns the list of recently read files.
     */
    public getRecentFiles(): string[] {
        return this.memory.recentFiles;
    }

    /**
     * Checks if a file has been recently read.
     */
    public hasRecentlyRead(filePath: string): boolean {
        return this.memory.recentFiles.includes(filePath);
    }

    /**
     * Sets the current strategy and logs it.
     */
    private setStrategy(strategy: CouncilStrategy, reason: string) {
        if (this.currentStrategy !== strategy) {
            this.currentStrategy = strategy;
            this.strategyHistory.push({ strategy, reason, timestamp: Date.now() });
            // Cap strategy history (only last 5 used for timeline)
            if (this.strategyHistory.length > 20) {
                this.strategyHistory = this.strategyHistory.slice(-20);
            }
            console.log(`[MarieCouncil] Strategy Shift: ${strategy} because "${reason}"`);

            // Mood shift based on strategy
            if (strategy === 'DEBUG') this.setMood('CAUTIOUS');
            if (strategy === 'EXECUTE') this.setMood('AGGRESSIVE');
            if (strategy === 'RESEARCH') this.setMood('INQUISITIVE');
            if (strategy === 'HYPE') this.setMood('ZEN');
        }
    }

    /**
     * Gets the current effective strategy.
     */
    public getStrategy(): CouncilStrategy {
        return this.currentStrategy;
    }

    /**
     * Gets a user-friendly status message about the council's state.
     */
    public getStatusMessage(): string {
        const lastVote = this.votes[this.votes.length - 1];
        if (!lastVote) return "Council is assembling...";
        return `${lastVote.agent} voted for ${lastVote.strategy}: "${lastVote.reason}"`;
    }

    // ── Health Assessment ──

    /**
     * Analyses recent history to detect loops, stalls, or sustained success.
     */
    public assessHealth(toolHistory: string[], errorCount: number): CouncilStrategy {
        // 1. PANIC Check — sustained failure
        if (errorCount >= 4) {
            this.registerVote('Strategist', 'PANIC', 'Critical failure threshold exceeded. Full stop.');
            return 'PANIC';
        }

        // 2. Debug Check — errors are mounting
        if (errorCount >= 2) {
            this.registerVote('Strategist', 'DEBUG', 'Errors are mounting. Cooling down.');
            return 'DEBUG';
        }

        // 3. Triple Repeat (A-A-A = stall)
        if (toolHistory.length >= 3) {
            const last3 = toolHistory.slice(-3);
            if (last3[0] === last3[1] && last3[1] === last3[2]) {
                this.registerVote('Strategist', 'RESEARCH', `Stall detected: ${last3[0]} called 3x in a row.`);
                return 'RESEARCH';
            }
        }

        // 4. A-B-A-B Loop Check
        if (toolHistory.length >= 4) {
            const last4 = toolHistory.slice(-4);
            if (last4[0] === last4[2] && last4[1] === last4[3]) {
                this.registerVote('Strategist', 'RESEARCH', 'Loop pattern detected. Need fresh context.');
                return 'RESEARCH';
            }
        }

        // 5. Sliding Window Diversity — last 6 tools, < 3 unique = low creativity
        if (toolHistory.length >= 6) {
            const last6 = toolHistory.slice(-6);
            const unique = new Set(last6).size;
            if (unique < 3) {
                this.registerVote('Strategist', 'RESEARCH', `Low tool diversity (${unique} unique in last 6). Consider fresh approach.`);
                return 'RESEARCH';
            }
        }

        // 6. Success Momentum Detection — sustained velocity triggers HYPE
        const momentum = this.assessMomentum();
        if (momentum === 'HYPE') {
            return 'HYPE';
        }

        // 7. Flow-based mood auto-correction
        if (this.memory.flowState < 20) {
            this.setMood('CAUTIOUS');
        }

        return 'EXECUTE';
    }

    // ── Momentum Assessment ──

    /**
     * Detects sustained high velocity and returns HYPE if conditions are met.
     * Conditions: success streak ≥ 8, flow ≥ 75, no recent errors.
     */
    public assessMomentum(): CouncilStrategy | null {
        if (
            this.memory.successStreak >= 8 &&
            this.memory.flowState >= 75 &&
            this.currentStrategy !== 'DEBUG' &&
            this.currentStrategy !== 'PANIC'
        ) {
            this.registerVote('Strategist', 'HYPE', `Sustained velocity: ${this.memory.successStreak} consecutive successes at flow ${this.memory.flowState}.`);
            return 'HYPE';
        }
        return null;
    }

    // ── Error Taxonomy ──

    /**
     * Classifies an error message into a category for type-specific decision making.
     */
    public classifyError(message: string): ErrorCategory {
        const lower = message.toLowerCase();
        if (lower.includes('syntax') || lower.includes('unexpected token') || lower.includes('parse error') || lower.includes('unterminated')) {
            return 'SYNTAX';
        }
        if (lower.includes('not found') || lower.includes('no such file') || lower.includes('enoent') || lower.includes('cannot find') || lower.includes('does not exist')) {
            return 'NOT_FOUND';
        }
        if (lower.includes('permission') || lower.includes('eacces') || lower.includes('denied') || lower.includes('forbidden')) {
            return 'PERMISSION';
        }
        if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('deadline')) {
            return 'TIMEOUT';
        }
        if (lower.includes('type') || lower.includes('undefined') || lower.includes('null') || lower.includes('cannot read') || lower.includes('is not a function')) {
            return 'LOGIC';
        }
        return 'UNKNOWN';
    }

    // ── Auto-Mood from Session Score ──

    /**
     * Synchronizes mood to the current session score grade.
     * Called at each heartbeat for continuous mood calibration.
     */
    public syncMoodToScore() {
        const { grade } = this.getSessionScore();
        switch (grade) {
            case 'S': this.setMood('ZEN'); break;
            case 'A': this.setMood('AGGRESSIVE'); break;
            case 'B': this.setMood('INQUISITIVE'); break;
            case 'C':
            case 'F': this.setMood('CAUTIOUS'); break;
        }
    }

    // ── Strategy Meta-Learning ──

    /**
     * Records the outcome of a chosen strategy.
     * Tracks if the strategy led to success or failure in the current context.
     */
    public recordStrategyOutcome(success: boolean) {
        const current = this.currentStrategy;
        const stats = this.strategyStats[current] || { attempts: 0, successes: 0 };
        stats.attempts++;
        if (success) stats.successes++;
        this.strategyStats[current] = stats;

        // Sync to blackboard for real-time visibility
        this.blackboard.writeRoutine('strategyEfficiency', this.strategyStats);

        // Adaptive Weighting: If strategy failed, penalize the agents who voted for it
        if (!success) {
            const lastVotes = this.votes.slice(-3).filter(v => v.strategy === current);
            for (const v of lastVotes) {
                this.agentWeights[v.agent] = Math.max(0.5, this.agentWeights[v.agent] - 0.1);
            }
        } else {
            const lastVotes = this.votes.slice(-3).filter(v => v.strategy === current);
            for (const v of lastVotes) {
                this.agentWeights[v.agent] = Math.min(3.0, this.agentWeights[v.agent] + 0.05);
            }
        }
        this.blackboard.write('agentWeights', this.agentWeights);
    }

    public getStrategyStats() {
        return this.strategyStats;
    }

    // ── Heartbeat ──

    /**
     * Returns a compact live state for periodic emission.
     * Cheaper than a full snapshot — designed for high-frequency polling.
     */
    public getHeartbeat(): {
        strategy: CouncilStrategy;
        mood: CouncilMood;
        flow: number;
        streak: number;
        errors: number;
        toolCount: number;
    } {
        return {
            strategy: this.currentStrategy,
            mood: this.currentMood,
            flow: this.memory.flowState,
            streak: this.memory.successStreak,
            errors: this.memory.totalErrorCount, // O(1) access
            toolCount: this.memory.toolHistory.length
        };
    }

    // ── Council Snapshot ──

    /**
     * Returns a serializable snapshot of the Council's state.
     * Used by Scribe, telemetry, and system prompt injection.
     */
    public getSnapshot(): {
        strategy: CouncilStrategy;
        mood: CouncilMood;
        flowState: number;
        errorHotspots: Record<string, number>;
        toolHistoryLength: number;
        recentFiles: string[];
        lastVote?: string;
        strategyTimeline: { strategy: string, reason: string, ago: string }[];
        comboPeak: number;
        successStreak: number;
        moodHistory: CouncilMood[];
        agentWeights: Record<string, number>;
        toolExecutions: any[];
    } {
        // Snapshot Caching: return cached snapshot if still fresh (< 100ms old)
        const now = Date.now();
        if (this.cachedSnapshot && (now - this.snapshotTimestamp) < this.SNAPSHOT_CACHE_TTL) {
            return this.cachedSnapshot;
        }

        const lastVote = this.votes[this.votes.length - 1];

        // Build strategy timeline (last 5 shifts with relative timestamps)
        const timeline = this.strategyHistory.slice(-5).map(s => ({
            strategy: s.strategy,
            reason: s.reason,
            ago: `${Math.round((now - s.timestamp) / 1000)}s ago`
        }));

        const snapshot = {
            strategy: this.currentStrategy,
            mood: this.currentMood,
            flowState: this.memory.flowState,
            errorHotspots: { ...this.memory.errorHotspots },
            toolHistoryLength: this.memory.toolHistory.length,
            recentFiles: [...this.memory.recentFiles],
            lastVote: lastVote ? `${lastVote.agent}: ${lastVote.strategy} — ${lastVote.reason}` : undefined,
            strategyTimeline: timeline,
            comboPeak: this.comboPeak,
            successStreak: this.memory.successStreak,
            moodHistory: [...this.moodHistory],
            agentWeights: { ...this.agentWeights },
            toolExecutions: [...this.memory.toolExecutions]
        };

        // Cache the snapshot
        this.cachedSnapshot = snapshot;
        this.snapshotTimestamp = now;

        return snapshot;
    }

    // ── Predictive Failure Detection ──

    /**
     * Predicts if a tool+file combo is likely to fail based on recent history.
     * Returns a warning string if pattern detected, null otherwise.
     */
    public predictFailure(toolName: string, filePath?: string): string | null {
        if (!filePath) return null;

        // Check: same tool failed on same file 2+ times recently
        const recentFailures = this.memory.toolExecutions
            .slice(-15)
            .filter(t => !t.success && t.name === toolName && t.filePath === filePath);

        if (recentFailures.length >= 2) {
            const lastError = this.memory.errorMessages[filePath]?.slice(-1)[0] || 'unknown';
            return `⚠️ PREDICTED FAILURE: ${toolName} has failed ${recentFailures.length}x on ${filePath}. Last error: ${lastError}. Consider a DIFFERENT tool or file.`;
        }

        return null;
    }

    // ── Recovery Pattern Memory ──

    /**
     * Records a successful recovery path: error key → recovery tool.
     */
    public recordRecovery(errorKey: string, recoveryTool: string) {
        const existing = this.recoveryPatterns.get(errorKey);
        if (existing) {
            existing.count++;
            existing.recoveryTool = recoveryTool;
        } else {
            const parts = errorKey.split(':');
            this.recoveryPatterns.set(errorKey, {
                failedTool: parts[0] || 'unknown',
                recoveryTool,
                count: 1
            });
        }
    }

    /**
     * Gets a recovery hint for a given error pattern.
     */
    public getRecoveryHint(toolName: string, filePath?: string): string | null {
        if (!filePath) return null;
        const key = `${toolName}:${filePath}`;
        const pattern = this.recoveryPatterns.get(key);
        if (pattern && pattern.count >= 1) {
            return `💡 RECOVERY HINT: When ${pattern.failedTool} fails on this file, ${pattern.recoveryTool} has worked ${pattern.count} time(s). Try that approach.`;
        }
        return null;
    }

    /**
     * Gets all recorded recovery patterns for reporting.
     */
    public getRecoveryPatterns(): Array<{ errorKey: string, failedTool: string, recoveryTool: string, count: number }> {
        return Array.from(this.recoveryPatterns.entries()).map(([key, val]) => ({
            errorKey: key,
            ...val
        }));
    }

    // ── Session Momentum Score ──

    /**
     * Computes a composite 0-100 session score combining flow, streak, error rate, diversity, and speed.
     */
    public getSessionScore(): { score: number; grade: 'S' | 'A' | 'B' | 'C' | 'F'; breakdown: { flowComponent: number; streakComponent: number; errorComponent: number; diversityComponent: number; speedComponent: number } } {
        const execs = this.memory.toolExecutions;
        const total = execs.length;

        const flowComponent = Math.round(this.memory.flowState * 0.25);
        const streakComponent = Math.round(Math.min(this.memory.successStreak / 20, 1) * 25);

        const failCount = total > 0 ? execs.filter(t => !t.success).length : 0;
        const errorRate = total > 0 ? failCount / total : 0;
        const errorComponent = Math.round((1 - errorRate) * 20);

        const recent10 = execs.slice(-10);
        const uniqueTools = new Set(recent10.map(t => t.name)).size;
        const diversityComponent = recent10.length > 0 ? Math.round((uniqueTools / Math.min(recent10.length, 8)) * 15) : 8;

        const avgSpeed = this.getAverageToolSpeed();
        let speedComponent = 8;
        if (avgSpeed > 0 && avgSpeed < 1000) speedComponent = 15;
        else if (avgSpeed < 2000) speedComponent = 12;
        else if (avgSpeed < 5000) speedComponent = 8;
        else if (avgSpeed >= 5000) speedComponent = 3;

        const score = Math.min(100, flowComponent + streakComponent + errorComponent + diversityComponent + speedComponent);

        let grade: 'S' | 'A' | 'B' | 'C' | 'F';
        if (score >= 90) grade = 'S';
        else if (score >= 75) grade = 'A';
        else if (score >= 55) grade = 'B';
        else if (score >= 35) grade = 'C';
        else grade = 'F';

        return { score, grade, breakdown: { flowComponent, streakComponent, errorComponent, diversityComponent, speedComponent } };
    }

    // ── Anti-Tunnel-Vision ──

    /**
     * Detects if the AI is fixated on too few files given multiple objectives.
     */
    public detectTunnelVision(objectiveCount: number): string | null {
        if (objectiveCount < 3) return null;

        const recent = this.memory.toolExecutions.slice(-10);
        if (recent.length < 5) return null;

        const uniqueFiles = new Set(recent.filter(t => t.filePath).map(t => t.filePath)).size;
        if (uniqueFiles <= 1 && recent.length >= 8) {
            return `👁️ TUNNEL VISION: You've only touched ${uniqueFiles} file(s) in the last ${recent.length} actions, but you have ${objectiveCount} objectives. Broaden your focus.`;
        }
        return null;
    }

    // ── PANIC Cool-Down ──

    public activatePanicCoolDown(turns: number = 3) {
        this.panicRecoveryTurns = turns;
    }

    public isInCoolDown(): boolean {
        return this.panicRecoveryTurns > 0;
    }
}
