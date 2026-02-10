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
    private toolsInFlight: Map<string, Promise<any>> = new Map();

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
        const session = new MarieSession(this.provider, saveHistory, messages, tracker);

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
                await processor.process({ ...tool, id: fakeId });
            }));
        }

        let finalContent = "";
        const toolBuffer: Map<number, any> = new Map();
        const toolResultBlocks: any[] = [];
        let turnFailureCount = 0;
        let totalToolCount = 0;
        let lastTokenTime = Date.now();

        const executeTool = async (toolCall: any) => {
            const tool = this.toolRegistry.getTool(toolCall.name);
            if (!tool) {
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
                if (repairedResult) toolResult = repairedResult;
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

        try {
            const stream = session.executeLoop(messages, signal, snapshot);
            for await (const event of stream) {
                const now = Date.now();
                const tokenDuration = now - lastTokenTime;
                lastTokenTime = now;

                if (event.type === 'content_delta') {
                    finalContent += event.text;
                    this.council.trackStreamCadence(tokenDuration, false);
                } else if (event.type === 'tool_call_delta') {
                    this.council.trackStreamCadence(tokenDuration, true);
                    let tb = toolBuffer.get(event.index);
                    if (!tb) {
                        tb = { id: event.id, name: event.name, inputString: "" };
                        toolBuffer.set(event.index, tb);
                    }
                    if (event.argumentsDelta) tb.inputString += event.argumentsDelta;

                    if (tb.name && tb.inputString.trim().endsWith('}')) {
                        try {
                            const input = JSON.parse(tb.inputString);
                            if (tb.inputString.split('{').length === tb.inputString.split('}').length) {
                                toolBuffer.delete(event.index);
                                totalToolCount++;
                                tracker.emitEvent({
                                    type: 'reasoning', runId: tracker.getRun().runId,
                                    text: `⚡ NEURAL DISPATCH: Streaming execution for ${tb.name}...`,
                                    elapsedMs: tracker.elapsedMs()
                                });

                                // Omni-Directional Merge: Fire independent tools in parallel
                                const target = input.path || input.targetFile || input.file || 'GLOBAL';
                                const executePromise = (async () => {
                                    // Wait for any previous tool on the same target to finish
                                    const existing = this.toolsInFlight.get(target);
                                    if (existing) await existing;

                                    const res = await executeTool({ id: tb.id, name: tb.name, input });
                                    toolResultBlocks.push(res);
                                })();

                                this.toolsInFlight.set(target, executePromise);
                                executePromise.finally(() => {
                                    if (this.toolsInFlight.get(target) === executePromise) {
                                        this.toolsInFlight.delete(target);
                                    }
                                });
                            }
                        } catch (e) { /* continue buffering */ }
                    }
                } else if (event.type === 'usage') {
                    tracker.getRun().usage = event.usage;
                }
            }

            // Wait for all mid-stream tools to finish before final flush
            await Promise.all(this.toolsInFlight.values());

            // Final Flush for any tools that didn't fire mid-stream (e.g. malformed final brace or just end of stream)
            for (const [index, tb] of Array.from(toolBuffer.entries())) {
                try {
                    const input = JSON.parse(tb.inputString);
                    const res = await executeTool({ id: tb.id, name: tb.name, input });
                    toolResultBlocks.push(res);
                    totalToolCount++;
                } catch (e) {
                    console.error(`Final flush failed for tool ${tb.name}:`, e);
                }
            }

            if (totalToolCount > 0) {
                this.council.recordQualityResponse();
                const nextErrorCount = (turnFailureCount === totalToolCount) ? consecutiveErrorCount + 1 : 0;
                messages.push({ role: "user", content: toolResultBlocks });

                await this.swarm.evaluateSwarm(tracker, nextErrorCount, messages);

                // Phase 9: Shotgun Recovery on Failure (Adapted for Neural Dispatch)
                if (turnFailureCount > 0 && this.strategist.isYolo) {
                    const firstFailure = toolResultBlocks.find(r => r.content?.includes('Error') || r.halt);
                    const failedFile = (firstFailure as any)?.content?.match(/path: (.*)/)?.[1] || this.lastFailedFile;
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

            if (tracker.getPendingObjectives().length > 0 && consecutiveErrorCount < 5 && finalContent.trim().length < 10) {
                this.council.recordShakyResponse();
                messages.push({ role: "user", content: "⚠️ SYSTEM ALERT: Objectives remain incomplete and response was empty. Please continue until verified." });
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
        if (snapshot.strategy === 'EXECUTE' && snapshot.flowState > 60 && hotFiles.length === 0 && snapshot.mood === 'AGGRESSIVE') return null;

        const parts: string[] = [`📊 Strategy: ${snapshot.strategy}, Mood: ${snapshot.mood}, Flow: ${snapshot.flowState}`];
        if (hotFiles.length > 0) parts.push(`⚠️ Hotspots: ${hotFiles.map(([f]) => f).join(', ')}`);

        // Phase 10: Intuition Injection
        const activeFile = snapshot.recentFiles[snapshot.recentFiles.length - 1];
        if (activeFile) {
            const intuition = this.council.getIntuition(activeFile);
            if (intuition.length > 0) parts.push(`🧠 HIVE INTUITION for ${activeFile}: ${intuition.join('; ')}`);
        }

        const staleFiles = snapshot.recentFiles.filter((f: string) => !snapshot.toolExecutions.slice(-15).some((e: any) => e.filePath === f));
        if (staleFiles.length > 4) parts.push(`💡 CONTEXT ADVISORY: ${staleFiles.length} files are stale. Consider cleanup.`);

        return '[COUNCIL DIRECTIVE]\n' + parts.join('\n');
    }

    private handleSuccess(tracker: MarieProgressTracker, toolCall: any, durationMs: number, successFile?: string) {
        this.strategist.trackSuccess(tracker, toolCall.name, durationMs);
        this.council.recordToolExecution(toolCall.name, durationMs, true, successFile);
        if (successFile && this.lastFailedFile === successFile) this.lastFailedFile = undefined;

        const filePath = (toolCall as any).input?.path || (toolCall as any).input?.targetFile;
        if (filePath) {
            this.council.recordFileContext(filePath);

            // Phase 10: Automatic Intuition Seeding
            if (this.council.getSuccessStreak() > 5) {
                this.council.recordIntuition(filePath, `Stable patterns detected via ${toolCall.name}`);
            }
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
