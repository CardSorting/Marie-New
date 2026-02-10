import { AIProvider } from "./AIProvider";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { ConfigService } from "../config/ConfigService";
import * as fs from 'fs';
import * as path from 'path';

export class MarieScribe {
    constructor(
        private provider: AIProvider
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

## Instructions
Write a concise Markdown report summarizing:
1.  **Executive Summary**: What was accomplished?
2.  **Code Impact**: Briefly mention the scope of changes (files touched, lines changed).
3.  **Verification Proof**: Highlight the specific evidence found by the Auditor.
4.  **Intimate Reflection**: A personal section where you analyze the "quality" of the run. Did it go smoothly? Were there errors? How do you feel about the code health?
5.  **Next Steps**: Any recommendations?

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
}
