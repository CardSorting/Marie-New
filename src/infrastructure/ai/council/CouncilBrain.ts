import { CouncilState } from './CouncilState';
import { CouncilStrategy, ErrorCategory } from './MarieCouncilTypes';

export class CouncilBrain {
    constructor(private state: CouncilState) { }

    public assessHealth(toolHistory: string[], errorCount: number): CouncilStrategy {
        if (errorCount >= 4) return 'PANIC';
        if (errorCount >= 2) return 'DEBUG';

        if (toolHistory.length >= 3) {
            const last3 = toolHistory.slice(-3);
            if (last3[0] === last3[1] && last3[1] === last3[2]) return 'RESEARCH';
        }

        if (toolHistory.length >= 4) {
            const last4 = toolHistory.slice(-4);
            if (last4[0] === last4[2] && last4[1] === last4[3]) return 'RESEARCH';
        }

        if (toolHistory.length >= 6) {
            const last6 = toolHistory.slice(-6);
            if (new Set(last6).size < 3) return 'RESEARCH';
        }

        if (this.assessMomentum() === 'HYPE') return 'HYPE';

        return 'EXECUTE';
    }

    public assessMomentum(): CouncilStrategy | null {
        if (this.state.memory.successStreak >= 8 && this.state.memory.flowState >= 75) {
            return 'HYPE';
        }
        return null;
    }

    public predictFailure(strategy: string, filePath?: string): string | null {
        if (!filePath) return null;
        const hotspot = this.state.memory.errorHotspots[filePath] || 0;
        if (hotspot >= 2 && strategy !== 'DEBUG' && strategy !== 'RESEARCH') {
            return `[PREDICTED FAILURE]: Risky strategy ${strategy} on high-error file ${filePath}.`;
        }
        return null;
    }

    public detectStrategicLoop(history: { strategy: CouncilStrategy }[]): boolean {
        if (history.length < 4) return false;
        const last4 = history.slice(-4);
        return last4[0].strategy === last4[2].strategy &&
            last4[1].strategy === last4[3].strategy &&
            last4[0].strategy !== last4[1].strategy;
    }

    public classifyError(message: string): ErrorCategory {
        const lower = message.toLowerCase();
        if (lower.includes('syntax') || lower.includes('unexpected token') || lower.includes('parse error')) return 'SYNTAX';
        if (lower.includes('not found') || lower.includes('enoent')) return 'NOT_FOUND';
        if (lower.includes('permission') || lower.includes('eacces')) return 'PERMISSION';
        if (lower.includes('timeout')) return 'TIMEOUT';
        if (lower.includes('type') || lower.includes('undefined') || lower.includes('null')) return 'LOGIC';
        return 'UNKNOWN';
    }

    public detectTunnelVision(pendingObjectiveCount: number): boolean {
        // Tunnel vision if we have many successes but objectives aren't closing
        return this.state.memory.successStreak > 5 && pendingObjectiveCount > 2;
    }

    public calculateSessionScore(): { score: number, grade: string } {
        const streakBonus = this.state.memory.successStreak * 2;
        const flowBonus = this.state.memory.flowState / 10;
        const errorPenalty = Object.values(this.state.memory.errorHotspots).reduce((a, b) => a + b, 0) * 5;

        const score = Math.max(0, Math.min(100, 50 + streakBonus + flowBonus - errorPenalty));
        let grade = 'C';
        if (score >= 95) grade = 'S+';
        else if (score >= 90) grade = 'S';
        else if (score >= 80) grade = 'A';
        else if (score >= 70) grade = 'B';
        else if (score < 30) grade = 'F';

        return { score, grade };
    }
}
