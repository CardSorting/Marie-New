import { MarieCouncil } from "../council/MarieCouncil.js";

/**
 * ATMOSPHERIC SEPARATION: MarieDirectiveService
 * Handles construction of Council Directives, intuition injection, and error history summaries.
 */
export class MarieDirectiveService {
    constructor(private council: MarieCouncil) { }

    public buildCouncilDirective(snapshot: any): string | null {
        const hotFiles = Object.entries(snapshot.errorHotspots).filter(([_, count]) => (count as number) >= 3);

        // Optimistic skip for aggressive/stable flows
        if (snapshot.strategy === 'EXECUTE' && snapshot.flowState > 60 && hotFiles.length === 0 && snapshot.mood === 'AGGRESSIVE') {
            return null;
        }

        const parts: string[] = [`📊 Strategy: ${snapshot.strategy}, Mood: ${snapshot.mood}, Flow: ${snapshot.flowState}`];

        if (hotFiles.length > 0) {
            parts.push(`⚠️ Hotspots: ${hotFiles.map(([f]) => f.split('/').pop()).join(', ')}`);
        }

        const yoloWeight = snapshot.agentWeights?.YOLO;
        if (typeof yoloWeight === 'number') {
            parts.push(`⚡ Founder Signal Weight: ${yoloWeight.toFixed(2)}`);
        }

        const yoloDecision = snapshot.lastYoloDecision;
        if (yoloDecision) {
            parts.push(`🧭 YOLO: ${yoloDecision.strategy} @ ${yoloDecision.confidence.toFixed(2)} (${yoloDecision.profile})`);
            if (yoloDecision.dampened && yoloDecision.dampenReason) {
                parts.push(`🛡️ YOLO Dampening: ${yoloDecision.dampenReason}`);
            }
        }

        // Phase 10: Intuition Injection
        const activeFile = snapshot.recentFiles[snapshot.recentFiles.length - 1];
        if (activeFile) {
            const intuition = this.council.getIntuition(activeFile);
            if (intuition.length > 0) {
                parts.push(`🧠 HIVE INTUITION for ${activeFile.split('/').pop()}: ${intuition.join('; ')}`);
            }
        }

        const toolExecutions = Array.isArray(snapshot.toolExecutions) ? snapshot.toolExecutions : [];
        const staleFiles = snapshot.recentFiles.filter((f: string) =>
            !toolExecutions.slice(-15).some((e: any) => e.filePath === f)
        );
        if (staleFiles.length > 4) {
            parts.push(`💡 CONTEXT ADVISORY: ${staleFiles.length} files are stale. Consider cleanup.`);
        }

        // Phase 12: Active Self-Healing (Ghost Critic Injection)
        const activeCritique = this.council.blackboard.read('activeCritique');
        if (activeCritique) {
            parts.push(`\n🚨 CRITICAL GHOST CRITIC FEEDBACK: "${activeCritique}"\nImmediate correction required.`);
            this.council.blackboard.clear('activeCritique'); // Consume the critique
        }

        return '[COUNCIL DIRECTIVE]\n' + parts.join('\n');
    }

    public getErrorMemorySummary(snapshot?: any): string {
        const hotspots = (snapshot || this.council.getSnapshot()).errorHotspots;
        return Object.entries(hotspots)
            .sort(([, a], [, b]) => (b as number) - (a as number))
            .slice(0, 2)
            .map(([f, c]) => `${f.split('/').pop()}(${c}x)`)
            .join('; ');
    }
}
