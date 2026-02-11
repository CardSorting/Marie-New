import { CouncilState as StateManager } from './CouncilState';
import { CouncilVote, CouncilStrategy, CouncilMood } from './MarieCouncilTypes';

export class CouncilConsensus {
    public agentWeights: Record<string, number> = { 'Strategist': 2.0, 'Auditor': 1.5, 'Engine': 1.0, 'QASRE': 1.2, 'ISO9001': 1.2, 'YOLO': 1.7 };
    public agentAccuracy: Record<string, { success: number, total: number }> = {
        'Strategist': { success: 0, total: 0 },
        'Auditor': { success: 0, total: 0 },
        'Engine': { success: 0, total: 0 },
        'QASRE': { success: 0, total: 0 },
        'ISO9001': { success: 0, total: 0 },
        'YOLO': { success: 0, total: 0 }
    };
    public entropyScore: number = 0;
    public lastConsensus: { strategy: CouncilStrategy, weights: Record<string, number> } | null = null;
    public consensusDirty: boolean = true;

    constructor(private state: StateManager) { }

    public registerVote(agent: 'Engine' | 'Strategist' | 'Auditor' | 'QASRE' | 'ISO9001' | 'YOLO', strategy: CouncilStrategy, reason: string, confidence: number = 1.0) {
        const vote: CouncilVote = {
            agent,
            strategy,
            reason,
            timestamp: Date.now(),
            confidence
        };

        this.state.addVote(vote);
        this.consensusDirty = true;
        this.calculateEntropy();
    }

    public calculateEntropy() {
        const recentVotes = this.state.getRecentVotes(3);
        if (recentVotes.length < 3) {
            this.entropyScore = 0;
            return;
        }

        const uniqueStrategies = new Set(recentVotes.map(v => v.strategy)).size;
        this.entropyScore = (uniqueStrategies - 1) * 50;

        if (this.entropyScore >= 100) {
            this.state.blackboard.write('highEntropyDetected', true);
        } else {
            this.state.blackboard.clear('highEntropyDetected');
        }
    }

    public getWinningStrategy(predictFailureFn: (s: CouncilStrategy) => boolean): CouncilStrategy | null {
        if (!this.consensusDirty && this.lastConsensus) return this.lastConsensus.strategy;

        const now = Date.now();
        const STALENESS_WINDOW = 30000;
        const recentVotes = this.state.getRecentVotes(3);
        if (recentVotes.length === 0) return null;

        // Fast-Path
        const topVote = recentVotes[recentVotes.length - 1];
        if (topVote && topVote.confidence >= 1.8) {
            this.lastConsensus = { strategy: topVote.strategy, weights: { [topVote.strategy]: topVote.confidence } };
            this.consensusDirty = false;
            return topVote.strategy;
        }

        const strategyCounts: Record<string, number> = {};
        for (const v of recentVotes) {
            let baseWeight = (this.agentWeights[v.agent] || 1.0) * (v.confidence || 1.0);

            // Founder momentum policy: YOLO accelerates in healthy conditions, throttles in risk.
            if (v.agent === 'YOLO') {
                const flow = this.state.memory.flowState;
                const totalErrors = this.state.memory.totalErrorCount;
                const hotspotCount = Object.keys(this.state.memory.errorHotspots || {}).length;
                const hasEntropyAlert = !!this.state.blackboard.read('highEntropyDetected');

                const healthy = flow >= 65 && totalErrors <= 3 && hotspotCount <= 2 && !hasEntropyAlert;
                const risky = flow < 35 || totalErrors > 8 || hotspotCount > 4 || hasEntropyAlert;

                if (healthy) baseWeight *= 1.2;
                if (risky) baseWeight *= 0.65;
            }

            const stats = this.state.strategyStats[v.strategy];
            if (stats && stats.attempts > 3) {
                const successRate = stats.successes / stats.attempts;
                if (successRate > 0.7) baseWeight *= 1.2;
                else if (successRate < 0.3) baseWeight *= 0.8;
            }

            if (predictFailureFn(v.strategy)) {
                baseWeight *= 0.2;
            }

            const fresh = (now - v.timestamp) > STALENESS_WINDOW ? 0.5 : 1.0;
            strategyCounts[v.strategy] = (strategyCounts[v.strategy] || 0) + (baseWeight * fresh);
        }

        let winningStrategy: CouncilStrategy = recentVotes[recentVotes.length - 1].strategy;
        let maxWeight = 0;
        for (const [s, w] of Object.entries(strategyCounts)) {
            if (w > maxWeight) {
                maxWeight = w;
                winningStrategy = s as CouncilStrategy;
            }
        }

        this.lastConsensus = { strategy: winningStrategy, weights: strategyCounts };
        this.consensusDirty = false;
        return winningStrategy;
    }

    public calibrateWeights(success: boolean) {
        const consensus = this.lastConsensus;
        if (!consensus) return;

        const recent = this.state.getRecentVotes(3);
        const winners = recent.filter(v => v.strategy === consensus.strategy);

        for (const agent of ['Engine', 'Strategist', 'Auditor', 'QASRE', 'ISO9001', 'YOLO'] as const) {
            const stats = this.agentAccuracy[agent];
            stats.total++;
            const supportedWinner = winners.some(v => v.agent === agent);
            if ((supportedWinner && success) || (!supportedWinner && !success)) {
                stats.success++;
            }

            const accuracy = stats.success / Math.max(1, stats.total);
            const base: Record<string, number> = { 'Strategist': 2.0, 'Auditor': 1.5, 'Engine': 1.0, 'QASRE': 1.2, 'ISO9001': 1.2, 'YOLO': 1.7 };
            let newWeight = (base[agent] || 1.0) * (0.8 + (accuracy * 0.4));

            // STABILITY GUARD: Ensure the weight is a finite number
            if (!Number.isFinite(newWeight)) {
                console.error(`[Council] INVALID WEIGHT DETECTED for ${agent}: ${newWeight}. Resetting to base.`);
                newWeight = base[agent] || 1.0;
            }
            this.agentWeights[agent] = newWeight;
        }
    }
}
