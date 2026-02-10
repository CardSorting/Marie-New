import { AIProvider } from "./AIProvider";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { ConfigService } from "../config/ConfigService";
import { RunTelemetry } from "../../domain/marie/MarieTypes";
import { MarieCouncil } from "./MarieCouncil";
import * as fs from 'fs';
import * as path from 'path';

export class MarieScribe {
    constructor(
        private provider: AIProvider,
        private council?: MarieCouncil
    ) { }

    public async generateReport(tracker: MarieProgressTracker): Promise<void> {
        tracker.emitEvent({
            type: 'reasoning',
            runId: tracker.getRun().runId,
            text: "Scribe: Documenting task evidence & metrics...",
            elapsedMs: tracker.elapsedMs()
        });

        const run = tracker.getRun();
        const duration = ((Date.now() - run.startedAt) / 1000).toFixed(1);
        const achievements = run.achieved.join('\n- ');

        // Metrics & Tool Usage (Phase 10)
        let toolStats = "No tools recorded.";
        if (run.toolUsage) {
            const totalCalls = Object.values(run.toolUsage).reduce((a, b) => a + b, 0);
            toolStats = Object.entries(run.toolUsage)
                .map(([k, v]) => `- \`${k}\`: ${v} (${Math.round((v / totalCalls) * 100)}%)`)
                .join('\n');
        }

        // Code Impact Analysis (Phase 11)
        let codeImpact = "No file changes recorded.";
        if (run.codeStats?.modifiedFiles) {
            const files = Object.entries(run.codeStats.modifiedFiles);
            if (files.length > 0) {
                const totalAdded = files.reduce((sum, [_, stats]) => sum + stats.added, 0);
                const totalRemoved = files.reduce((sum, [_, stats]) => sum + stats.removed, 0);

                codeImpact = `
**Total Impact:** ${files.length} files modified (+${totalAdded}, -${totalRemoved} lines).

**Detailed Breakdown:**
${files.map(([file, stats]) => `- \`${path.basename(file)}\`: +${stats.added}, -${stats.removed}`).join('\n')}
`;
            }
        }

        const metricsTable = `
| Metric | Value |
| :--- | :--- |
| Duration | ${duration}s |
| Steps | ${run.steps} |
| Tool Calls | ${run.tools} |
`;

        const objectives = run.objectives.map(o => {
            const statusIcon = o.status === 'verified' ? '✅' : (o.status === 'completed' ? '☑️' : '⬜');
            const evidence = o.verificationEvidence ? `\n  - **Evidence**: ${o.verificationEvidence}` : '';
            return `- ${statusIcon} **${o.label}**${evidence}`;
        }).join('\n');

        // Council Intelligence Section
        const councilSection = this.formatCouncilSection(run);

        const prompt = `You are Marie's "Scribe" - a reflective historian agent.
Your job is to write a "Task Completion Report" based on the work done.

## Context
User's Goal: (Inferred from objectives)
Achievements:
- ${achievements}

Objectives & Verification Status:
${objectives}

## Execution Metrics
${metricsTable}

## Tool Usage
${toolStats}

## Code Impact Analysis
${codeImpact}

## Reference Files
Active File: ${run.activeFilePath || 'None'}
Recent Files: ${run.metrics?.cherishedFiles?.join(', ') || 'None'}

## Council Intelligence
${councilSection}

## Session Analytics
${this.formatSessionAnalytics()}

## Instructions
Write a concise Markdown report summarizing:
1.  **Executive Summary**: What was accomplished?
2.  **Code Impact**: Briefly mention the scope of changes (files touched, lines changed).
3.  **Verification Proof**: Highlight the specific evidence found by the Auditor.
4.  **Council Analysis**: Summarize the AI's behavioral state — was it cautious or aggressive? Did it recover from errors well? Were there any loops or panics?
5.  **Intimate Reflection**: A personal section where you analyze the "quality" of the run. Did it go smoothly? Were there errors? How do you feel about the code health?
6.  **Next Steps**: Any recommendations?

Keep it professional, intimate, and assuring.`;

        try {
            const response = await this.provider.createMessage({
                model: ConfigService.getModel(),
                system: "You are an expert technical writer and historian. You value precision and intimacy.",
                messages: [{ role: 'user', content: prompt }],
                max_tokens: 1500,
            });

            const reportContent = typeof response.content === 'string' ? response.content : (response.content[0] as any)?.text || "Error generating report.";

            // Save report
            const reportPath = path.join(process.cwd(), '.marie', 'reports', `task_${run.runId}.md`);

            // Ensure dir exists
            const reportDir = path.dirname(reportPath);
            if (!fs.existsSync(reportDir)) {
                fs.mkdirSync(reportDir, { recursive: true });
            }

            fs.writeFileSync(reportPath, reportContent);

            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `Scribe: Report saved to ${reportPath} 📜`,
                elapsedMs: tracker.elapsedMs()
            });

        } catch (error) {
            console.error("Scribe error:", error);
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: "Scribe failed to write report.",
                elapsedMs: tracker.elapsedMs()
            });
        }
    }

    private formatCouncilSection(run: RunTelemetry): string {
        const cs = run.councilSnapshot;
        if (!cs) return 'No Council data available for this run.';

        const hotspotEntries = Object.entries(cs.errorHotspots || {})
            .filter(([_, c]) => (c as number) >= 1);
        const hotspots = hotspotEntries.length > 0
            ? hotspotEntries.map(([f, c]) => `- \`${f}\`: ${c} errors`).join('\n')
            : 'None';

        const lines = [
            `- **Final Strategy**: ${cs.strategy}`,
            `- **Final Mood**: ${cs.mood}`,
            `- **Flow State**: ${cs.flowState}/100`,
            `- **Tool History Length**: ${cs.toolHistoryLength}`,
            `- **Success Streak**: ${cs.successStreak} (Peak: ${cs.comboPeak})`,
            `- **Error Hotspots**:`,
            hotspots,
            `- **Last Council Vote**: ${cs.lastVote || 'None'}`
        ];

        return lines.join('\n');
    }

    private formatSessionAnalytics(): string {
        if (!this.council) return 'No session analytics available.';

        const score = this.council.getSessionScore();
        const avgSpeed = this.council.getAverageToolSpeed();
        const executions = this.council.getToolExecutions();
        const recoveries = this.council.getRecoveryPatterns();

        const lines: string[] = [
            `- **Session Score**: ${score.grade} (${score.score}/100)`,
            `  - Flow: ${score.breakdown.flowComponent}/25, Streak: ${score.breakdown.streakComponent}/25, Errors: ${score.breakdown.errorComponent}/20, Diversity: ${score.breakdown.diversityComponent}/15, Speed: ${score.breakdown.speedComponent}/15`,
            `- **Avg Tool Speed**: ${avgSpeed}ms`,
        ];

        // Fastest/slowest
        if (executions.length > 0) {
            const sorted = [...executions].sort((a, b) => a.durationMs - b.durationMs);
            const fastest = sorted[0];
            const slowest = sorted[sorted.length - 1];
            lines.push(`- **Fastest Tool**: ${fastest.name} (${fastest.durationMs}ms)`);
            lines.push(`- **Slowest Tool**: ${slowest.name} (${slowest.durationMs}ms)`);
        }

        // Recovery patterns
        if (recoveries.length > 0) {
            lines.push(`- **Recovery Patterns Learned**:`);
            for (const r of recoveries) {
                lines.push(`  - ${r.failedTool} → ${r.recoveryTool} (used ${r.count}x)`);
            }
        }

        // Tool Efficiency Heatmap
        const heatmap = this.formatToolEfficiency(executions);
        if (heatmap) {
            lines.push(`- **Tool Efficiency Heatmap**:`);
            lines.push(heatmap);
        }

        return lines.join('\n');
    }

    /**
     * Generates a per-tool efficiency breakdown: avg duration, success rate, total calls.
     */
    private formatToolEfficiency(executions: Array<{ name: string; durationMs: number; success: boolean }>): string | null {
        if (executions.length === 0) return null;

        // Aggregate by tool name
        const toolMap = new Map<string, { total: number; successes: number; totalDuration: number }>();
        for (const exec of executions) {
            const entry = toolMap.get(exec.name) || { total: 0, successes: 0, totalDuration: 0 };
            entry.total++;
            if (exec.success) entry.successes++;
            entry.totalDuration += exec.durationMs;
            toolMap.set(exec.name, entry);
        }

        // Sort by total calls descending
        const sorted = [...toolMap.entries()].sort((a, b) => b[1].total - a[1].total);

        // Format top 8 tools
        const lines: string[] = [];
        for (const [name, stats] of sorted.slice(0, 8)) {
            const avgMs = Math.round(stats.totalDuration / stats.total);
            const successRate = Math.round((stats.successes / stats.total) * 100);
            const bar = successRate >= 90 ? '🟢' : successRate >= 70 ? '🟡' : '🔴';
            lines.push(`  - ${bar} \`${name}\`: ${stats.total} calls, ${avgMs}ms avg, ${successRate}% success`);
        }

        return lines.join('\n');
    }
}
