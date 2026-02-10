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

/**
 * Entry point for the AI Engine. Thin orchestrator of modular units.
 */
export class MarieEngine {
    private scribe: MarieScribe;
    private strategist: MarieStrategist;
    private council: MarieCouncil;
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
                text: `🧠 HIVE MIND: Injecting ${injectedTools.length} proactive actions...`,
                elapsedMs: tracker.elapsedMs()
            });

            for (const tool of injectedTools) {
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
            }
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
                if (toolCalls.length > 0) {
                    const toolResultBlocks: any[] = [];
                    let turnFailureCount = 0;

                    for (const toolCall of toolCalls) {
                        const tool = this.toolRegistry.getTool(toolCall.name);
                        if (!tool) {
                            console.warn(`AI Hallucinated tool: ${toolCall.name}`);
                            this.council.recordShakyResponse();
                            toolResultBlocks.push({ type: "tool_result", tool_use_id: toolCall.id, content: `Error: Tool "${toolCall.name}" not found in registry.` });
                            continue;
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
                            return toolResult;
                        }

                        if (typeof toolResult === 'string' && toolResult.startsWith('Error')) {
                            // Phase 6: Fuzzy Hallucination Repair
                            if (toolResult.includes('no such file') || toolResult.includes('NOT_FOUND') || toolResult.includes('does not exist')) {
                                const failedPath = errorFile;
                                if (failedPath && typeof failedPath === 'string') {
                                    const snapshot = this.council.getSnapshot();
                                    const recentFiles = snapshot.recentFiles;
                                    let bestMatch: string | undefined;
                                    let bestSim = 0;

                                    for (const f of recentFiles) {
                                        const sim = StringUtils.similarity(failedPath, f);
                                        if (sim > 0.8 && sim > bestSim) {
                                            bestSim = sim;
                                            bestMatch = f;
                                        }
                                    }

                                    if (bestMatch) {
                                        tracker.emitEvent({
                                            type: 'reasoning',
                                            runId: tracker.getRun().runId,
                                            text: `🔧 FUZZY REPAIR: Hallucination detected for "${failedPath}". Closest match: "${bestMatch}" (${Math.round(bestSim * 100)}%). Retrying...`,
                                            elapsedMs: tracker.elapsedMs()
                                        });
                                        const patchedInput = { ...(toolCall as any).input };
                                        if (patchedInput.path) patchedInput.path = bestMatch;
                                        if (patchedInput.targetFile) patchedInput.targetFile = bestMatch;
                                        if (patchedInput.file) patchedInput.file = bestMatch;

                                        const retryResult = await processor.process({ ...toolCall, input: patchedInput });
                                        if (typeof retryResult === 'string' && !retryResult.startsWith('Error')) {
                                            tracker.recordHeuristicFix(toolCall.name);
                                            this.handleSuccess(tracker, toolCall, Date.now() - startTime, bestMatch);
                                            toolResultBlocks.push({ type: "tool_result", tool_use_id: toolCall.id, content: retryResult });
                                            continue;
                                        }
                                    }
                                }
                            }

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
                        const hbInterval = this.council.getStrategy() === 'PANIC' ? 2 : this.council.getStrategy() === 'HYPE' ? 10 : 5;
                        if (this.toolCallCounter % hbInterval === 0) {
                            const hb = this.council.getHeartbeat();
                            tracker.emitEvent({ type: 'council_heartbeat', runId: tracker.getRun().runId, strategy: hb.strategy, mood: hb.mood, flow: hb.flow, streak: hb.streak, errors: hb.errors, toolCount: hb.toolCount, elapsedMs: tracker.elapsedMs() });
                            tracker.getRun().councilSnapshot = this.council.getSnapshot();
                            this.council.syncMoodToScore();
                        }

                        toolResultBlocks.push({ type: "tool_result", tool_use_id: toolCall.id, content: toolResult });
                    }

                    const nextErrorCount = (turnFailureCount === toolCalls.length) ? consecutiveErrorCount + 1 : 0;
                    messages.push({ role: "user", content: toolResultBlocks });

                    const councilStrategy = this.strategist.assessTurn(nextErrorCount);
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
}
