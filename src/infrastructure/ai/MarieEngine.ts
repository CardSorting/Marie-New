import * as vscode from 'vscode';
import { AIProvider } from "./AIProvider";
import { ToolRegistry } from "../tools/ToolRegistry";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { MarieSession } from "./MarieSession";
import { MarieEventDispatcher } from "./MarieEventDispatcher";
import { MarieToolProcessor } from "./MarieToolProcessor";
import { MarieGhostService } from "../../services/MarieGhostService";
import { ConfigService } from "../config/ConfigService";
import { MarieAuditor } from "./MarieAuditor";
import { MarieScribe } from "./MarieScribe";
import { MarieStrategist } from "./MarieStrategist";
import { MarieCouncil } from "./MarieCouncil";
import { StringUtils } from "../../plumbing/utils/StringUtils";
import { MarieResponse } from "./MarieResponse";
import { MarieAgentSwarm } from "./MarieAgentSwarm";

/**
 * Entry point for the AI Engine. Thin orchestrator of modular units.
 */
export class MarieEngine {
    private scribe: MarieScribe;
    private strategist: MarieStrategist;
    private council: MarieCouncil;
    private swarm: MarieAgentSwarm;
    private toolCallCounter: number = 0;
    private lastFailedFile: string | undefined;

    constructor(
        private provider: AIProvider,
        private toolRegistry: ToolRegistry,
        private approvalRequester: (name: string, input: any) => Promise<boolean>
    ) {
        this.council = new MarieCouncil();
        this.scribe = new MarieScribe(provider, this.council);
        this.strategist = new MarieStrategist(this.council);
        this.swarm = new MarieAgentSwarm(this.council, this.strategist, new MarieAuditor(provider, toolRegistry, approvalRequester, this.council));
    }

    public async chatLoop(
        messages: any[],
        tracker: MarieProgressTracker,
        saveHistory: (telemetry?: any) => Promise<void>,
        signal?: AbortSignal,
        consecutiveErrorCount: number = 0
    ): Promise<string> {
        const dispatcher = new MarieEventDispatcher(tracker);
        const session = new MarieSession(this.provider, saveHistory, tracker);

        // Phase 12: Hype Start
        if (tracker.getRun().steps === 0 && !tracker.getRun().isResuming) {
            this.strategist.hypeStart(tracker);
        }

        // Council: Decay flow if stale
        this.council.decayFlowIfStale();

        // Council-Aware Directive Injection
        const snapshot = this.council.getSnapshot();
        const directive = this.buildCouncilDirective(snapshot);
        if (directive) {
            messages.push({ role: "user", content: directive });
        }

        const processor = new MarieToolProcessor(
            this.toolRegistry,
            tracker,
            async (name, input) => {
                if (await this.strategist.shouldAutoApprove(name, input)) {
                    tracker.emitEvent({
                        type: 'checkpoint',
                        runId: tracker.getRun().runId,
                        status: 'approved',
                        toolName: name,
                        summary: { what: 'Auto-Approved', why: 'LGTM', impact: 'High Velocity' },
                        elapsedMs: tracker.elapsedMs()
                    });
                    return true;
                }
                return this.approvalRequester(name, input);
            },
            this.council
        );

        // HIVE MIND: Proactive Tool Injection
        const pendingObjectives = tracker.getPendingObjectives();
        const activeFile = tracker.getRun().activeFilePath;
        const rankedObjectives = this.strategist.rankObjectivesByProximity(pendingObjectives, activeFile);
        const injectedTools = await this.strategist.injectProactiveTools(tracker, messages, rankedObjectives.length);

        if (injectedTools.length > 0) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `🧠 HIVE MIND: Injecting ${injectedTools.length} proactive actions in parallel...`,
                elapsedMs: tracker.elapsedMs()
            });

            await Promise.all(injectedTools.map(async (tool) => {
                const fakeId = `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const toolCall = { type: 'tool_use', id: fakeId, name: tool.name, input: tool.input };

                this.strategist.announceToolStart(tracker, tool.name, tool.input);
                try {
                    const result = await processor.process(toolCall);
                    this.council.recordToolCall(tool.name);
                    messages.push({ role: 'assistant', content: [toolCall] });
                    messages.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: fakeId, content: result }] });
                    this.strategist.trackSuccess(tracker, tool.name, 100);
                } catch (e) {
                    console.error("Failed to execute proactive tool", e);
                }
            }));
        }

        let finalContent = "";
        try {
            for await (const event of session.executeLoop(messages, signal, {
                ...this.council.getSnapshot(),
                sessionScore: this.council.getSessionScore(),
                recoveryPatterns: this.council.getRecoveryPatterns().map(p => ({ failedTool: p.failedTool, recoveryTool: p.recoveryTool, count: p.count }))
            })) {
                dispatcher.dispatch(event);
            }

            const lastMessage = messages[messages.length - 1];
            const response = MarieResponse.wrap(lastMessage.content);
            const content = response.getRaw();

            // Quality Tracking
            if (response.hasToolCalls()) {
                this.council.recordQualityResponse();
            } else if (response.getTrimmed().length < 5 && tracker.getPendingObjectives().length > 0) {
                this.council.recordShakyResponse();
            }

            if (response.hasToolCalls()) {
                const toolCalls = response.getToolCalls();
                const flowScore = this.council.getSessionScore();

                // Phase 9: Proactive Ghost Snapshotting
                const snapshotFiles = Array.from(new Set(toolCalls.map((t: any) => t.input?.path || t.input?.targetFile).filter(Boolean)));
                for (const f of snapshotFiles as string[]) {
                    try {
                        const content = await vscode.workspace.openTextDocument(f).then((d: vscode.TextDocument) => d.getText());
                        this.council.takeGhostSnapshot(f, content);
                    } catch (e) { /* silent fail on snapshots */ }
                }

                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: `⚡ PROCEEDING WITH EXECUTION (Flow: ${flowScore.score}${flowScore.grade})...`,
                    elapsedMs: tracker.elapsedMs()
                });

                if (toolCalls.length > 0) {
                    const toolResultBlocks: any[] = [];
                    let turnFailureCount = 0;

                    const readTools = toolCalls.filter(tc => ['read_file', 'view_file', 'list_dir', 'grep_search', 'search_web', 'get_file_diagnostics'].includes(tc.name));
                    const writeTools = toolCalls.filter(tc => !['read_file', 'view_file', 'list_dir', 'grep_search', 'search_web', 'get_file_diagnostics'].includes(tc.name));

                    const executeTool = async (toolCall: any) => {
                        const tool = this.toolRegistry.getTool(toolCall.name);
                        if (!tool) {
                            console.warn(`AI Hallucinated tool: ${toolCall.name}`);
                            this.council.recordShakyResponse();
                            return { type: "tool_result", tool_use_id: toolCall.id, content: `Error: Tool "${toolCall.name}" not found in registry.` };
                        }

                        this.strategist.announceToolStart(tracker, toolCall.name, (toolCall as any).input);
                        const startTime = Date.now();
                        this.council.recordToolCall(toolCall.name);

                        let toolResult = await processor.process(toolCall);
                        const durationMs = Date.now() - startTime;
                        const errorFile = (toolCall as any).input?.path || (toolCall as any).input?.targetFile || (toolCall as any).input?.file;

                        if (typeof toolResult === 'string' && toolResult.startsWith('HALT:')) {
                            this.strategist.trackFailure(tracker, toolCall.name, errorFile);
                            this.council.updateFlowState(-30);
                            return { halt: true, result: toolResult };
                        }

                        if (typeof toolResult === 'string' && toolResult.startsWith('Error')) {
                            const repairedResult = await this.performFuzzyRepair(toolCall, toolResult, tracker, processor);
                            if (repairedResult) {
                                toolResult = repairedResult;
                            }
                        }

                        if (typeof toolResult === 'string' && toolResult.startsWith('Error')) {
                            this.strategist.trackFailure(tracker, toolCall.name, errorFile);
                            this.council.updateFlowState(-20);
                            turnFailureCount++;
                            if (errorFile) {
                                this.council.recordError(errorFile, toolResult, toolCall.name);
                                this.lastFailedFile = errorFile;
                            }
                        } else {
                            this.handleSuccess(tracker, toolCall, durationMs, errorFile);
                        }

                        this.toolCallCounter++;
                        return { type: "tool_result", tool_use_id: toolCall.id, content: toolResult };
                    };

                    // 1. Run all read tools in parallel
                    if (readTools.length > 0) {
                        tracker.emitEvent({ type: 'reasoning', runId: tracker.getRun().runId, text: `⚡ PARALLEL READ: Executing ${readTools.length} read operations...`, elapsedMs: tracker.elapsedMs() });
                        const readResults = await Promise.all(readTools.map(executeTool));
                        toolResultBlocks.push(...readResults);
                    }

                    // 2. Run write tools with independent file parallelism
                    if (writeTools.length > 0) {
                        tracker.emitEvent({ type: 'reasoning', runId: tracker.getRun().runId, text: `⚡ DEEP PARALLEL WRITE: Executing ${writeTools.length} write operations with file-isolation...`, elapsedMs: tracker.elapsedMs() });

                        const fileGroups: Record<string, any[]> = {};
                        const independentTools: any[] = [];

                        for (const tool of writeTools) {
                            const path = (tool as any).input?.path || (tool as any).input?.targetFile || (tool as any).input?.file || 'GLOBAL';
                            if (path === 'GLOBAL') {
                                independentTools.push(tool);
                            } else {
                                if (!fileGroups[path]) fileGroups[path] = [];
                                fileGroups[path].push(tool);
                            }
                        }

                        // Run independent tools and the FIRST tool in each file group in parallel
                        const parallelTasks = [
                            ...independentTools.map(t => executeTool(t)),
                            ...Object.values(fileGroups).map(async (group) => {
                                let groupResults = [];
                                for (const tool of group) {
                                    // Mid-Turn Pivot: If council strategy shifted away from EXECUTE, abort.
                                    const currentStrategy = this.council.getStrategy();
                                    if (currentStrategy !== 'EXECUTE' && currentStrategy !== 'HYPE') {
                                        groupResults.push({ type: "tool_result", tool_use_id: tool.id, content: `⚠️ ABORTED: Strategy shifted to ${currentStrategy} mid-turn.` });
                                        continue;
                                    }

                                    const res = await executeTool(tool);
                                    groupResults.push(res);
                                    if ((res as any).halt) break;
                                }
                                return groupResults;
                            })
                        ];

                        const results = await Promise.all(parallelTasks);
                        for (const res of results) {
                            if (Array.isArray(res)) {
                                toolResultBlocks.push(...res);
                            } else {
                                toolResultBlocks.push(res);
                            }
                        }
                    }

                    const nextErrorCount = (turnFailureCount === toolCalls.length) ? consecutiveErrorCount + 1 : 0;
                    messages.push({ role: "user", content: toolResultBlocks });

                    await this.swarm.evaluateSwarm(tracker, nextErrorCount, messages);

                    // Phase 9: Shotgun Recovery on Failure
                    if (turnFailureCount > 0 && this.strategist.isYolo) {
                        const firstFailure = toolResultBlocks.find(r => r.content?.includes('Error') || r.halt);
                        const failedFile = toolCalls.find((t: any) => t.id === firstFailure?.tool_use_id)?.input?.path;
                        if (failedFile) {
                            const shotgunTools = await this.swarm.runShotgunRecovery(tracker, failedFile);
                            const shotgunResults = await Promise.all(shotgunTools.map((t: any) => executeTool({ ...t, id: `shotgun-${Date.now()}-${Math.random()}` } as any)));
                            toolResultBlocks.push(...shotgunResults);
                        }
                    }

                    const councilStrategy = this.council.getStrategy();
                    if (councilStrategy === 'PANIC') {
                        this.council.activatePanicCoolDown(3);
                        const sessionScore = this.council.getSessionScore();
                        const errorMemory = this.getErrorMemorySummary();
                        messages.push({ role: "user", content: `🚨 COUNCIL PANIC PROTOCOL: Session Score: ${sessionScore.grade}(${sessionScore.score}/100).\nError hotspots: ${errorMemory}\n\nYou MUST call \`perform_strategic_planning\` to create an entirely new plan.` });
                        return await this.chatLoop(messages, tracker, saveHistory, signal, 0);
                    }

                    await saveHistory(tracker.getRun());
                    return await this.chatLoop(messages, tracker, saveHistory, signal, nextErrorCount);
                }
            }

            finalContent = response.getText();

            if (tracker.getPendingObjectives().length > 0 && consecutiveErrorCount < 5) {
                messages.push({ role: "user", content: "⚠️ SYSTEM ALERT: Objectives remain incomplete. Please continue until verified." });
                return await this.chatLoop(messages, tracker, saveHistory, signal, consecutiveErrorCount + 1);
            }

            // Auditor & Scribe
            if (consecutiveErrorCount < 3 && finalContent.length > 20) {
                const auditor = new MarieAuditor(this.provider, this.toolRegistry, this.approvalRequester, this.council);
                const rejection = await auditor.audit(messages, tracker, saveHistory);
                if (rejection) {
                    messages.push({ role: "user", content: `⚠️ AUDITOR FEEDBACK: ${rejection}` });
                    return await this.chatLoop(messages, tracker, saveHistory, signal, consecutiveErrorCount + 1);
                }
                tracker.getRun().councilSnapshot = this.council.getSnapshot();
                await this.scribe.generateReport(tracker);
            }
        } finally {
            MarieGhostService.clearAll();
            dispatcher.clear();
        }

        tracker.setObjectiveStatus('execute_plan', 'completed');
        tracker.setObjectiveStatus('deliver_result', 'completed');
        this.strategist.celebrateVictory(tracker);
        this.council.recordStrategyOutcome(true);

        return finalContent;
    }

    private buildCouncilDirective(snapshot: any): string | null {
        const hotFiles = Object.entries(snapshot.errorHotspots).filter(([_, count]) => (count as number) >= 3);
        if (snapshot.strategy === 'EXECUTE' && snapshot.flowState > 60 && hotFiles.length === 0) return null;

        const parts: string[] = [`📊 Strategy: ${snapshot.strategy}, Mood: ${snapshot.mood}, Flow: ${snapshot.flowState}`];
        if (hotFiles.length > 0) parts.push(`⚠️ Hotspots: ${hotFiles.map(([f]) => f).join(', ')}`);

        const staleFiles = snapshot.recentFiles.filter((f: string) => !snapshot.toolExecutions.slice(-15).some((e: any) => e.filePath === f));
        if (staleFiles.length > 4) parts.push(`💡 CONTEXT ADVISORY: ${staleFiles.length} files are stale. Consider cleanup.`);

        return '[COUNCIL DIRECTIVE]\n' + parts.join('\n');
    }

    private handleSuccess(tracker: MarieProgressTracker, toolCall: any, durationMs: number, successFile?: string) {
        this.strategist.trackSuccess(tracker, toolCall.name, durationMs);
        this.council.recordToolExecution(toolCall.name, durationMs, true, successFile);
        if (successFile && this.lastFailedFile === successFile) this.lastFailedFile = undefined;
        if (['read_file', 'view_file', 'list_dir'].includes(toolCall.name)) {
            const filePath = (toolCall as any).input?.path || (toolCall as any).input?.targetFile;
            if (filePath) this.council.recordFileContext(filePath);
        }
    }

    private getErrorMemorySummary(): string {
        const hotspots = this.council.getSnapshot().errorHotspots;
        return Object.entries(hotspots).sort(([, a], [, b]) => (b as number) - (a as number)).slice(0, 2).map(([f, c]) => `${f}(${c}x)`).join('; ');
    }

    /**
     * Phase 6: Fuzzy Hallucination Repair
     * Attempts to automatically correct minor typos in tool calls using Levenshtein similarity.
     */
    private async performFuzzyRepair(toolCall: any, error: string, tracker: MarieProgressTracker, processor: MarieToolProcessor): Promise<string | null> {
        // 1. Tool Name Repair
        const registeredTools = this.toolRegistry.getTools().map(t => t.name);
        const bestToolMatch = registeredTools
            .map(name => ({ name, similarity: StringUtils.similarity(toolCall.name, name) }))
            .sort((a, b) => b.similarity - a.similarity)[0];

        if (bestToolMatch && bestToolMatch.similarity > 0.8 && bestToolMatch.name !== toolCall.name) {
            tracker.emitEvent({ type: 'reasoning', runId: tracker.getRun().runId, text: `🩹 FUZZY REPAIR: Fixing tool name hallucination: ${toolCall.name} -> ${bestToolMatch.name}`, elapsedMs: tracker.elapsedMs() });
            toolCall.name = bestToolMatch.name;
            return await processor.process(toolCall);
        }

        // 2. Path Repair (if "File not found")
        if (error.includes('ENOENT') || error.includes('not found')) {
            const problematicPath = toolCall.input?.path || toolCall.input?.targetFile || toolCall.input?.file;
            if (problematicPath && typeof problematicPath === 'string') {
                const snapshot = this.council.getSnapshot();
                const recentFiles = snapshot.recentFiles || [];
                const bestPathMatch = recentFiles
                    .map(f => ({ path: f, similarity: StringUtils.similarity(problematicPath, f) }))
                    .sort((a, b) => b.similarity - a.similarity)[0];

                if (bestPathMatch && bestPathMatch.similarity > 0.85 && bestPathMatch.path !== problematicPath) {
                    tracker.emitEvent({ type: 'reasoning', runId: tracker.getRun().runId, text: `🩹 FUZZY REPAIR: Fixing path hallucination: ${problematicPath} -> ${bestPathMatch.path}`, elapsedMs: tracker.elapsedMs() });
                    if (toolCall.input.path) toolCall.input.path = bestPathMatch.path;
                    if (toolCall.input.targetFile) toolCall.input.targetFile = bestPathMatch.path;
                    if (toolCall.input.file) toolCall.input.file = bestPathMatch.path;
                    return await processor.process(toolCall);
                }
            }
        }

        return null;
    }
}
