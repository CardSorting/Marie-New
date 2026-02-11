import * as vscode from 'vscode';
import { AIProvider } from "../providers/AIProvider";
import { ToolRegistry } from "../../tools/ToolRegistry";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { MarieSession } from "./MarieSession";
import { MarieEventDispatcher } from "./MarieEventDispatcher";
import { MarieToolProcessor } from "./MarieToolProcessor";
import { MarieGhostService } from "../../../services/MarieGhostService";
import { ConfigService } from "../../config/ConfigService";
import { MarieAuditor } from "../agents/MarieAuditor";
import { MarieScribe } from "../agents/MarieScribe";
import { MarieStrategist } from "../agents/MarieStrategist";
import { MarieCouncil } from "../council/MarieCouncil";
import { StringUtils } from "../../../plumbing/utils/StringUtils";
import { MarieResponse } from "./MarieResponse";
import { MarieAgentSwarm } from "../agents/MarieAgentSwarm";
import { MarieQASRE } from "../agents/MarieQASRE";
import { MarieISO9001 } from "../agents/MarieISO9001";
import { MarieYOLO } from "../agents/MarieYOLO";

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
    private toolsInFlight: Map<string, { write: Promise<any> | null, reads: Set<Promise<any>> }> = new Map();
    private contentBuffer: string = "";
    private lastContentEmit: number = 0;

    constructor(
        private provider: AIProvider,
        private toolRegistry: ToolRegistry,
        private approvalRequester: (name: string, input: any) => Promise<boolean>
    ) {
        this.council = new MarieCouncil();
        this.scribe = new MarieScribe(provider, this.council);
        this.strategist = new MarieStrategist(this.council);
        this.swarm = new MarieAgentSwarm(
            this.council,
            this.strategist,
            new MarieAuditor(provider, toolRegistry, approvalRequester, this.council),
            new MarieQASRE(provider, this.council),
            new MarieISO9001(provider),
            new MarieYOLO(provider)
        );
    }

    public async chatLoop(
        messages: any[],
        tracker: MarieProgressTracker,
        saveHistory: (telemetry?: any) => Promise<void>,
        signal?: AbortSignal,
        consecutiveErrorCount: number = 0,
        depth: number = 0
    ): Promise<string> {
        if (depth > 15) {
            throw new Error("Extreme Stability Alert: Maximum chatLoop depth reached. Possible infinite reasoning loop detected.");
        }
        const dispatcher = new MarieEventDispatcher(tracker);
        const session = new MarieSession(this.provider, saveHistory, messages, tracker);

        // Phase 12: Hype Start
        if (tracker.getRun().steps === 0 && !tracker.getRun().isResuming) {
            this.strategist.hypeStart(tracker);
        }

        // Council: Decay flow if stale
        this.council.decayFlowIfStale();
        this.council.clearTurnState();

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

        // HIVE MIND: Proactive Tool Injection (with 800ms Reflex Timeout)
        const pendingObjectives = tracker.getPendingObjectives();
        const activeFile = tracker.getRun().activeFilePath;
        const rankedObjectives = this.strategist.rankObjectivesByProximity(pendingObjectives, activeFile);

        const injectionPromise = this.strategist.injectProactiveTools(tracker, messages, rankedObjectives.length);
        const timeoutPromise = new Promise<any[]>(resolve => setTimeout(() => resolve([]), 800));

        const injectedTools = await Promise.race([injectionPromise, timeoutPromise]);

        if (injectedTools.length > 0) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `🧠 HIVE MIND: Injecting ${injectedTools.length} proactive actions in parallel...`,
                elapsedMs: tracker.elapsedMs()
            });

            await Promise.all(injectedTools.map(async (tool) => {
                const fakeId = `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                await processor.process({ ...tool, id: fakeId }, signal);
            }));
        }

        let finalContent = "";
        const toolBuffer: Map<number, any> = new Map();
        const parsedInputCache = new Map<string, any>(); // Cache for parsed JSON to avoid re-parsing on retry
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

            let toolResult = await processor.process(toolCall, signal);
            const durationMs = Date.now() - startTime;
            const errorFile = (toolCall as any).input?.path || (toolCall as any).input?.targetFile || (toolCall as any).input?.file;

            if (typeof toolResult === 'string' && toolResult.startsWith('HALT:')) {
                this.strategist.trackFailure(tracker, toolCall.name, errorFile);
                this.council.updateFlowState(-30);
                return { halt: true, result: toolResult };
            }

            if (typeof toolResult === 'string' && toolResult.startsWith('Error')) {
                const repairedResult = await this.performFuzzyRepair(toolCall, toolResult, tracker, processor, snapshot, signal);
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
                    this.contentBuffer += event.text;
                    if (now - this.lastContentEmit > 100) {
                        tracker.emitStream(this.contentBuffer);
                        this.contentBuffer = "";
                        this.lastContentEmit = now;
                    }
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
                            // JSON Parse Caching: avoid re-parsing if we've seen this exact input before
                            let input = parsedInputCache.get(tb.inputString);
                            if (!input) {
                                input = JSON.parse(tb.inputString);
                                parsedInputCache.set(tb.inputString, input);
                                // Limit cache size to prevent unbounded growth
                                if (parsedInputCache.size > 50) {
                                    const firstKey = parsedInputCache.keys().next().value;
                                    if (firstKey) parsedInputCache.delete(firstKey);
                                }
                            }
                            if (tb.inputString.split('{').length === tb.inputString.split('}').length) {
                                toolBuffer.delete(event.index);
                                totalToolCount++;
                                tracker.emitEvent({
                                    type: 'reasoning', runId: tracker.getRun().runId,
                                    text: `⚡ NEURAL DISPATCH: Streaming execution for ${tb.name}...`,
                                    elapsedMs: tracker.elapsedMs()
                                });

                                // Omni-Directional Merge: Fire independent tools in parallel (RWLock)
                                const target = input.path || input.targetFile || input.file || 'GLOBAL';
                                const isWrite = ['write_to_file', 'replace_file_content', 'multi_replace_file_content', 'run_command', 'delete_file'].includes(tb.name);

                                const executePromise = (async () => {
                                    // RWLock Logic:
                                    // 1. Get current locks on target
                                    let lock = this.toolsInFlight.get(target);
                                    if (!lock) {
                                        lock = { write: null, reads: new Set() };
                                        this.toolsInFlight.set(target, lock);
                                    }

                                    // 2. Wait for dependencies (with 30s timeout)
                                    const waitWithTimeout = async (promise: Promise<any> | null) => {
                                        if (!promise) return;
                                        const startAcquire = Date.now();
                                        const monitorId = setInterval(() => {
                                            const elapsed = Date.now() - startAcquire;
                                            if (elapsed > 5000) {
                                                console.warn(`[Marie] SLOW LOCK: Acquisition on ${target} taking ${elapsed}ms...`);
                                                tracker.emitEvent({ type: 'reasoning', runId: tracker.getRun().runId, text: `⚠️ SLOW LOCK: Acquisition on ${target} is delayed...`, elapsedMs: tracker.elapsedMs() });
                                            }
                                        }, 5000);

                                        const timeout = new Promise((_, reject) =>
                                            setTimeout(() => reject(new Error(`Extreme Stability: Lock Acquisition Timeout on ${target}`)), 30000)
                                        );
                                        try {
                                            return await Promise.race([promise, timeout]);
                                        } finally {
                                            clearInterval(monitorId);
                                        }
                                    };

                                    if (isWrite) {
                                        // Writer must wait for ALL reads AND any existing write
                                        if (lock.write) await waitWithTimeout(lock.write);
                                        await waitWithTimeout(Promise.allSettled(Array.from(lock.reads)));

                                        // Take Write Lock
                                        // (Double-check after await)
                                        lock = this.toolsInFlight.get(target)!;
                                        while (lock.write || lock.reads.size > 0) {
                                            if (signal?.aborted) throw new Error("Aborted while waiting for lock");
                                            if (lock.write) await waitWithTimeout(lock.write);
                                            if (lock.reads.size > 0) await waitWithTimeout(Promise.allSettled(Array.from(lock.reads)));
                                            lock = this.toolsInFlight.get(target)!;
                                        }
                                    } else {
                                        // Reader only waits for WRITE
                                        if (lock.write) await waitWithTimeout(lock.write);
                                    }

                                    // 3. register self
                                    const selfPromise = executeTool({ id: tb.id, name: tb.name, input })
                                        .then(res => { toolResultBlocks.push(res); return res; });

                                    if (isWrite) {
                                        lock.write = selfPromise;
                                    } else {
                                        lock.reads.add(selfPromise);
                                    }

                                    try {
                                        await selfPromise;
                                    } finally {
                                        // 4. Release Lock
                                        if (isWrite) {
                                            lock.write = null;
                                        } else {
                                            lock.reads.delete(selfPromise);
                                        }
                                        // Cleanup if empty
                                        if (!lock.write && lock.reads.size === 0) {
                                            this.toolsInFlight.delete(target);
                                        }
                                    }
                                })();
                            }
                        } catch (e) { /* continue buffering */ }
                    }
                } else if (event.type === 'usage') {
                    tracker.getRun().usage = event.usage;
                }
            }

            // Flush remaining content deltas
            if (this.contentBuffer.length > 0) {
                tracker.emitStream(this.contentBuffer);
                this.contentBuffer = "";
                this.lastContentEmit = Date.now();
            }

            // Wait for all mid-stream tools to finish before final flush
            const allPromises: Promise<any>[] = [];
            for (const lock of this.toolsInFlight.values()) {
                if (lock.write) allPromises.push(lock.write);
                lock.reads.forEach(p => allPromises.push(p));
            }
            await Promise.all(allPromises);

            // Final Flush for any tools that didn't fire mid-stream (e.g. malformed final brace or just end of stream)
            for (const [index, tb] of Array.from(toolBuffer.entries())) {
                try {
                    // Use cached parse if available
                    let input = parsedInputCache.get(tb.inputString);
                    if (!input) {
                        input = JSON.parse(tb.inputString);
                        parsedInputCache.set(tb.inputString, input);
                    }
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

                // Optimistic Swarm Evaluation: Fire-and-forget ALWAYS
                // "Async Neuro-Link": The Swarm muses in the background while the Model thinking starts.
                // Any critical course-corrections will be picked up in the *next* Council Directive.
                tracker.emitEvent({ type: 'reasoning', runId: tracker.getRun().runId, text: "⚡ OMNI-SPEED: Swarm Evaluation dispatched to background thread.", elapsedMs: tracker.elapsedMs() });

                this.swarm.evaluateSwarm(tracker, nextErrorCount, messages)
                    .catch(e => console.error("Swarm Eval Async Error", e));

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
                    const errorMemory = this.getErrorMemorySummary(snapshot);
                    messages.push({ role: "user", content: `🚨 COUNCIL PANIC PROTOCOL: Session Score: ${sessionScore.grade}(${sessionScore.score}/100).\nError hotspots: ${errorMemory}\n\nYou MUST call \`perform_strategic_planning\` to create an entirely new plan.` });
                    return await this.chatLoop(messages, tracker, saveHistory, signal, 0, depth + 1);
                }

                // Fire-and-forget saveHistory to unblock next turn loops
                saveHistory(tracker.getRun()).catch(e => console.error("History Save Async Error", e));
                return await this.chatLoop(messages, tracker, saveHistory, signal, nextErrorCount, depth + 1);
            }

            if (tracker.getPendingObjectives().length > 0 && consecutiveErrorCount < 5 && finalContent.trim().length < 10) {
                this.council.recordShakyResponse();
                messages.push({ role: "user", content: "⚠️ SYSTEM ALERT: Objectives remain incomplete and response was empty. Please continue until verified." });
                return await this.chatLoop(messages, tracker, saveHistory, signal, consecutiveErrorCount + 1, depth + 1);
            }

            // Auditor & Scribe (Optimized for High Throughput)
            if (consecutiveErrorCount < 3 && finalContent.length > 20) {
                // 1. Conditional Auditor: Only block if Council is worried or flow is low
                // Reuse the snapshot from the top of chatLoop to avoid redundant deep copies
                const needsAudit = (
                    snapshot.mood === 'CAUTIOUS' ||
                    snapshot.mood === 'DOUBT' ||
                    snapshot.mood === 'FRICTION' ||
                    snapshot.flowState < 40 ||
                    Object.keys(snapshot.errorHotspots).length > 0
                );

                if (needsAudit) {
                    tracker.emitEvent({
                        type: 'reasoning',
                        runId: tracker.getRun().runId,
                        text: `🕵️ AUDITOR INTERVENTION: Mood is ${snapshot.mood}, Flow is ${snapshot.flowState}. Verifying...`,
                        elapsedMs: tracker.elapsedMs()
                    });
                    const auditor = new MarieAuditor(this.provider, this.toolRegistry, this.approvalRequester, this.council);
                    const rejection = await auditor.audit(messages, tracker, saveHistory);
                    if (rejection) {
                        messages.push({ role: "user", content: `⚠️ AUDITOR FEEDBACK: ${rejection}` });
                        return await this.chatLoop(messages, tracker, saveHistory, signal, consecutiveErrorCount + 1, depth + 1);
                    }
                } else {
                    tracker.emitEvent({
                        type: 'reasoning',
                        runId: tracker.getRun().runId,
                        text: `⚡ SWARM TRUST: High flow (${snapshot.flowState}) & good mood (${snapshot.mood}). Skipping blocking audit.`,
                        elapsedMs: tracker.elapsedMs()
                    });
                }

                // 2. Non-Blocking Scribe: Fire and forget (reuse cached snapshot)
                tracker.getRun().councilSnapshot = snapshot;
                this.scribe.generateReport(tracker).catch(e => console.error("Scribe async error:", e));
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

        const yoloWeight = snapshot.agentWeights?.YOLO;
        if (typeof yoloWeight === 'number') {
            parts.push(`⚡ Founder Signal Weight (YOLO): ${yoloWeight.toFixed(2)}`);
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
            if (intuition.length > 0) parts.push(`🧠 HIVE INTUITION for ${activeFile}: ${intuition.join('; ')}`);
        }

        const staleFiles = snapshot.recentFiles.filter((f: string) => !snapshot.toolExecutions.slice(-15).some((e: any) => e.filePath === f));
        if (staleFiles.length > 4) parts.push(`💡 CONTEXT ADVISORY: ${staleFiles.length} files are stale. Consider cleanup.`);

        // Phase 12: Active Self-Healing (Ghost Critic Injection)
        const activeCritique = this.council.blackboard.read('activeCritique');
        if (activeCritique) {
            parts.push(`\n🚨 CRITICAL GHOST CRITIC FEEDBACK: "${activeCritique}"\nImmediate correction required.`);
            this.council.blackboard.clear('activeCritique'); // Consume the critique
        }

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

    private getErrorMemorySummary(snapshot?: any): string {
        const hotspots = (snapshot || this.council.getSnapshot()).errorHotspots;
        return Object.entries(hotspots).sort(([, a], [, b]) => (b as number) - (a as number)).slice(0, 2).map(([f, c]) => `${f}(${c}x)`).join('; ');
    }

    /**
     * Phase 6: Fuzzy Hallucination Repair
     * Attempts to automatically correct minor typos in tool calls using Levenshtein similarity.
     */
    private async performFuzzyRepair(toolCall: any, error: string, tracker: MarieProgressTracker, processor: MarieToolProcessor, cachedSnapshot?: any, signal?: AbortSignal): Promise<string | null> {
        // 1. Tool Name Repair — single-pass find-max (no intermediate arrays)
        const registeredTools = this.toolRegistry.getTools();
        let bestToolName = '';
        let bestToolSim = 0;
        for (const t of registeredTools) {
            const sim = StringUtils.similarity(toolCall.name, t.name);
            if (sim > bestToolSim) { bestToolSim = sim; bestToolName = t.name; }
        }
        const bestToolMatch = bestToolName ? { name: bestToolName, similarity: bestToolSim } : null;

        if (bestToolMatch && bestToolMatch.similarity > 0.8 && bestToolMatch.name !== toolCall.name) {
            tracker.emitEvent({ type: 'reasoning', runId: tracker.getRun().runId, text: `🩹 FUZZY REPAIR: Fixing tool name hallucination: ${toolCall.name} -> ${bestToolMatch.name}`, elapsedMs: tracker.elapsedMs() });
            toolCall.name = bestToolMatch.name;
            return await processor.process(toolCall, signal);
        }

        // 2. Path Repair (if "File not found")
        if (error.includes('ENOENT') || error.includes('not found')) {
            const problematicPath = toolCall.input?.path || toolCall.input?.targetFile || toolCall.input?.file;
            if (problematicPath && typeof problematicPath === 'string') {
                const recentFiles = (cachedSnapshot || this.council.getSnapshot()).recentFiles || [];
                let bestPathName = '';
                let bestPathSim = 0;
                for (const f of recentFiles) {
                    const sim = StringUtils.similarity(problematicPath, f);
                    if (sim > bestPathSim) { bestPathSim = sim; bestPathName = f; }
                }
                const bestPathMatch = bestPathName ? { path: bestPathName, similarity: bestPathSim } : null;

                if (bestPathMatch && bestPathMatch.similarity > 0.85 && bestPathMatch.path !== problematicPath) {
                    tracker.emitEvent({ type: 'reasoning', runId: tracker.getRun().runId, text: `🩹 FUZZY REPAIR: Fixing path hallucination: ${problematicPath} -> ${bestPathMatch.path}`, elapsedMs: tracker.elapsedMs() });
                    if (toolCall.input.path) toolCall.input.path = bestPathMatch.path;
                    if (toolCall.input.targetFile) toolCall.input.targetFile = bestPathMatch.path;
                    if (toolCall.input.file) toolCall.input.file = bestPathMatch.path;
                    return await processor.process(toolCall, signal);
                }
            }
        }

        return null;
    }
}
