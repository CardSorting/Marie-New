import * as fs from 'fs';
import * as path from 'path';

export interface PersistentSwarmMemory {
    recoveryPatterns: Array<{ failedTool: string, recoveryTool: string, count: number }>;
    lifetimeToolStats: Record<string, { total: number, successes: number, totalDuration: number }>;
    highScores: Array<{ score: number, grade: string, timestamp: number }>;
    strategyStats: Record<string, { attempts: number, successes: number }>;
}

export class MarieMemoryStore {
    private static memoryPath = path.join(process.cwd(), '.marie', 'swarm_memory.json');

    static load(): PersistentSwarmMemory {
        try {
            if (fs.existsSync(this.memoryPath)) {
                const data = fs.readFileSync(this.memoryPath, 'utf8');
                return JSON.parse(data);
            }
        } catch (e) {
            console.warn("[MarieMemoryStore] Failed to load memory:", e);
        }
        return {
            recoveryPatterns: [],
            lifetimeToolStats: {},
            highScores: [],
            strategyStats: {}
        };
    }

    static save(memory: PersistentSwarmMemory) {
        try {
            const dir = path.dirname(this.memoryPath);
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
            fs.writeFileSync(this.memoryPath, JSON.stringify(memory, null, 2));
        } catch (e) {
            console.error("[MarieMemoryStore] Failed to save memory:", e);
        }
    }

    /**
     * Updates cumulative stats with data from a single run.
     */
    static syncRun(
        recoveryPatterns: Array<{ failedTool: string, recoveryTool: string, count: number }>,
        toolExecutions: Array<{ name: string, durationMs: number, success: boolean }>,
        sessionScore: { score: number, grade: string }
    ) {
        const memory = this.load();

        // 1. Sync Recovery Patterns (Merge by failedTool + recoveryTool)
        for (const p of recoveryPatterns) {
            const existing = memory.recoveryPatterns.find(ep => ep.failedTool === p.failedTool && ep.recoveryTool === p.recoveryTool);
            if (existing) {
                existing.count += p.count;
            } else {
                memory.recoveryPatterns.push(p);
            }
        }

        // 2. Sync Lifetime Tool Stats
        for (const exec of toolExecutions) {
            const stats = memory.lifetimeToolStats[exec.name] || { total: 0, successes: 0, totalDuration: 0 };
            stats.total++;
            if (exec.success) stats.successes++;
            stats.totalDuration += exec.durationMs;
            memory.lifetimeToolStats[exec.name] = stats;
        }

        // 3. Sync High Scores (Keep top 10)
        memory.highScores.push({ ...sessionScore, timestamp: Date.now() });
        memory.highScores.sort((a, b) => b.score - a.score);
        memory.highScores = memory.highScores.slice(0, 10);

        this.save(memory);
    }
}
