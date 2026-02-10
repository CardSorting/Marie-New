import { AIProvider } from "./AIProvider";
import { ToolRegistry } from "../tools/ToolRegistry";
import { MarieProgressTracker } from "./MarieProgressTracker";
import { MarieSession } from "./MarieSession";
import { MarieEventDispatcher } from "./MarieEventDispatcher";
import { MarieToolProcessor } from "./MarieToolProcessor";
import { MarieGhostService } from "../../services/MarieGhostService";
import { VALIDATOR_SYSTEM_PROMPT } from "../../prompts";
import { ConfigService } from "../config/ConfigService";
import { MarieAuditor } from "./MarieAuditor";
import { MarieScribe } from "./MarieScribe";
import { MarieStrategist } from "./MarieStrategist";
import { MarieCouncil } from "./MarieCouncil";

/**
 * Entry point for the AI Engine. Thin orchestrator of modular units.
 */
export class MarieEngine {
    private scribe: MarieScribe;
    private strategist: MarieStrategist;
    private council: MarieCouncil;
    private toolCallCounter: number = 0;
    private lastFailedFile: string | undefined; // For recovery auto-recording // For heartbeat emission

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

        // Phase 12: Hype Start (Only on fresh start, checking empty tracker)
        if (tracker.getRun().steps === 0 && !tracker.getRun().isResuming) {
            this.strategist.hypeStart(tracker);
        }

        // Council: Decay flow if stale (no tools in >30s)
        this.council.decayFlowIfStale();

        // Council-Aware Directive Injection
        // Inject a system-level nudge based on the Council's current state
        const snapshot = this.council.getSnapshot();
        const directive = this.buildCouncilDirective(snapshot);
        if (directive) {
            messages.push({
                role: "user",
                content: directive
            });
        }

        // Phase 12: Auto-Approval Wrapper
        const processor = new MarieToolProcessor(
            this.toolRegistry,
            tracker,
            async (name, input, diff) => {
                // Check if Strategist permits auto-approval ("LGTM")
                if (await this.strategist.shouldAutoApprove(name, input)) {
                    tracker.emitEvent({
                        type: 'checkpoint',
                        runId: tracker.getRun().runId,
                        status: 'approved',
                        toolName: name,
                        summary: { what: 'Auto-Approved', why: 'LGTM', impact: 'High Velocity' },
                        elapsedMs: tracker.elapsedMs()
                    });
                    // We still return true to signify approval
                    return true;
                }
                // Fallback to manual UI approval
                return this.approvalRequester(name, input);
            },
            this.council
        );

        // HIVE MIND: Proactive Tool Injection
        // The Strategist can force tools to run before the model thinks.
        const pendingObjectives = tracker.getPendingObjectives();
        const injectedTools = await this.strategist.injectProactiveTools(tracker, messages, pendingObjectives.length);
        if (injectedTools.length > 0) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `🧠 HIVE MIND: Injecting ${injectedTools.length} proactive actions...`,
                elapsedMs: tracker.elapsedMs()
            });
        }

        // Execute Injected Tools
        if (injectedTools.length > 0) {
            for (const tool of injectedTools) {
                // Construct a fake tool call object
                const fakeId = `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                const toolCall = {
                    type: 'tool_use',
                    id: fakeId,
                    name: tool.name,
                    input: tool.input
                };

                this.strategist.announceToolStart(tracker, tool.name, tool.input);

                try {
                    const result = await processor.process(toolCall);

                    // Record injected tools to Council history
                    this.council.recordToolCall(tool.name);

                    // Add to history so model sees it!
                    // We add a pair: Assistant (Tool Call) -> User (Result)
                    messages.push({
                        role: 'assistant',
                        content: [toolCall]
                    });
                    messages.push({
                        role: 'user',
                        content: [{
                            type: 'tool_result',
                            tool_use_id: fakeId,
                            content: result
                        }]
                    });

                    this.strategist.trackSuccess(tracker, tool.name, 100); // 100ms fake duration
                } catch (e: any) {
                    console.error("Failed to execute proactive tool", e);
                }
            }
        }

        let finalContent = "";

        try {
            // Reactive Event Flow
            for await (const event of session.executeLoop(messages, signal, {
                ...this.council.getSnapshot(),
                sessionScore: this.council.getSessionScore(),
                recoveryPatterns: this.council.getRecoveryPatterns().map(p => ({ failedTool: p.failedTool, recoveryTool: p.recoveryTool, count: p.count }))
            })) {
                dispatcher.dispatch(event);
            }

            // The session.executeLoop now handles history saving internally after the stream ends.
            // We need to retrieve the final message to check for tool calls.
            const lastMessage = messages[messages.length - 1];
            const content = lastMessage.content;

            if (Array.isArray(content)) {
                const toolCalls = content.filter(c => c.type === 'tool_use');
                if (toolCalls.length > 0) {
                    const toolResultBlocks: any[] = [];
                    let turnFailureCount = 0;

                    for (const toolCall of toolCalls) {
                        // Phase 14: Announce Start
                        this.strategist.announceToolStart(tracker, toolCall.name, (toolCall as any).input);
                        const startTime = Date.now();

                        // Council: Record tool call for loop detection
                        this.council.recordToolCall(toolCall.name);

                        const toolResult = await processor.process(toolCall);
                        const durationMs = Date.now() - startTime;

                        // Check for HALT signal
                        if (typeof toolResult === 'string' && toolResult.startsWith('HALT:')) {
                            const haltFile = (toolCall as any).input?.path || (toolCall as any).input?.targetFile;
                            this.strategist.trackFailure(tracker, toolCall.name, haltFile);
                            this.council.updateFlowState(-30);
                            tracker.emitProgressUpdate('Agent halted due to critical failure.');
                            return toolResult;
                        }

                        // Check for Error signal
                        if (typeof toolResult === 'string' && toolResult.startsWith('Error')) {
                            const errorFile = (toolCall as any).input?.path || (toolCall as any).input?.targetFile || (toolCall as any).input?.file;
                            this.strategist.trackFailure(tracker, toolCall.name, errorFile);
                            this.council.updateFlowState(-20);
                            turnFailureCount++;

                            // Error Hotspot: record with tool name for recovery tracking
                            if (errorFile) {
                                this.council.recordError(errorFile, toolResult, toolCall.name);
                                this.lastFailedFile = errorFile; // Track for recovery auto-recording
                            }

                            // Pre-Emptive Failure Warning: check if this pattern is predicted to fail
                            const prediction = this.council.predictFailure(toolCall.name, errorFile);
                            if (prediction) {
                                tracker.emitEvent({
                                    type: 'reasoning',
                                    runId: tracker.getRun().runId,
                                    text: prediction,
                                    elapsedMs: tracker.elapsedMs()
                                });
                            }
                        } else {
                            // Phase 14: Track Success with Duration
                            this.strategist.trackSuccess(tracker, toolCall.name, durationMs);

                            // Record rich execution in Council
                            const successFile = (toolCall as any).input?.path || (toolCall as any).input?.targetFile || (toolCall as any).input?.file;
                            this.council.recordToolExecution(toolCall.name, durationMs, true, successFile);

                            // Recovery Auto-Recording: if this success is on the same file as a recent failure, record recovery
                            if (successFile && this.lastFailedFile === successFile) {
                                // The Council's recordToolExecution handles recovery detection internally,
                                // but we also explicitly clear the tracking state
                                this.lastFailedFile = undefined;
                            }

                            // Track writes for diagnostic pulse
                            if (['write_to_file', 'replace_file_content', 'multi_replace_file_content'].includes(toolCall.name)) {
                                const writePath = (toolCall as any).input?.targetFile || (toolCall as any).input?.path || (toolCall as any).input?.file;
                                if (writePath) {
                                    this.strategist.recordWrite(writePath);
                                }
                            }

                            // File Context: Record reads to blackboard
                            if (['read_file', 'view_file', 'list_dir'].includes(toolCall.name)) {
                                const filePath = (toolCall as any).input?.path || (toolCall as any).input?.targetFile;
                                if (filePath) {
                                    this.council.recordFileContext(filePath);
                                }
                            }
                        }

                        // Dynamic Heartbeat: PANIC=every 2, EXECUTE=every 5, HYPE=every 10
                        this.toolCallCounter++;
                        const heartbeatInterval = this.council.getStrategy() === 'PANIC' ? 2
                            : this.council.getStrategy() === 'HYPE' ? 10 : 5;
                        if (this.toolCallCounter % heartbeatInterval === 0) {
                            const heartbeat = this.council.getHeartbeat();
                            tracker.emitEvent({
                                type: 'council_heartbeat',
                                runId: tracker.getRun().runId,
                                strategy: heartbeat.strategy,
                                mood: heartbeat.mood,
                                flow: heartbeat.flow,
                                streak: heartbeat.streak,
                                errors: heartbeat.errors,
                                toolCount: heartbeat.toolCount,
                                elapsedMs: tracker.elapsedMs()
                            });
                            // Also update telemetry snapshot
                            tracker.getRun().councilSnapshot = this.council.getSnapshot();

                            // Auto-mood calibration: sync mood to session score at each heartbeat
                            this.council.syncMoodToScore();
                        }

                        toolResultBlocks.push({
                            type: "tool_result",
                            tool_use_id: toolCall.id,
                            content: toolResult
                        });
                    }

                    // Strategic Stall Detection
                    // If ALL tools in this turn failed, increment the error count.
                    // If valid work was done, reset the count.
                    const nextErrorCount = (turnFailureCount === toolCalls.length)
                        ? consecutiveErrorCount + 1
                        : 0;

                    messages.push({
                        role: "user",
                        content: toolResultBlocks
                    });

                    // Council Strategy Assessment — adaptive intervention
                    const councilStrategy = this.strategist.assessTurn(nextErrorCount);
                    const adaptiveThreshold = this.council.getAdaptiveErrorThreshold();

                    if (councilStrategy === 'PANIC') {
                        // Activate cool-down to suppress proactive injection during recovery
                        this.council.activatePanicCoolDown(3);

                        // Context-aware PANIC message enriched with Council intelligence
                        const errorMemory = this.getErrorMemorySummary();
                        const recoveryPatterns = this.council.getRecoveryPatterns();
                        const recoveryHint = recoveryPatterns.length > 0
                            ? `\nProven recovery paths: ${recoveryPatterns.slice(0, 3).map(p => `${p.failedTool}→${p.recoveryTool}(${p.count}x)`).join(', ')}`
                            : '';
                        const sessionScore = this.council.getSessionScore();

                        tracker.emitEvent({
                            type: 'reasoning',
                            runId: tracker.getRun().runId,
                            text: `🚨 COUNCIL PANIC: Critical failure threshold exceeded. Session: ${sessionScore.grade}(${sessionScore.score}). Cool-down active (3 turns). Forcing full replan.`,
                            elapsedMs: tracker.elapsedMs()
                        });
                        messages.push({
                            role: "user",
                            content: `🚨 COUNCIL PANIC PROTOCOL: You have hit a critical failure wall. Session Score: ${sessionScore.grade}(${sessionScore.score}/100).${errorMemory ? '\nError hotspots: ' + errorMemory : ''}${recoveryHint}\n\nYou MUST:\n1. Summarize what has gone wrong in the last several attempts.\n2. Identify the ROOT CAUSE of the repeated failures.\n3. Call \`perform_strategic_planning\` to create an entirely new plan from scratch.\n4. Do NOT retry the same approach. A fundamentally different strategy is required.`
                        });
                        return await this.chatLoop(messages, tracker, saveHistory, signal, 0);
                    } else if (councilStrategy === 'HYPE') {
                        // HYPE mode: sustained high velocity, encourage momentum
                        tracker.emitEvent({
                            type: 'reasoning',
                            runId: tracker.getRun().runId,
                            text: `🔥 COUNCIL HYPE: Sustained velocity detected! Streak: ${this.council.getSuccessStreak()}, Flow: ${this.council.getFlowState()}. RIDE THE WAVE!`,
                            elapsedMs: tracker.elapsedMs()
                        });
                    } else if (councilStrategy === 'DEBUG') {
                        const errorMemory = this.getErrorMemorySummary();
                        // Recovery Pattern Injection: if proven recovery exists, inject it
                        const recoveryPatterns = this.council.getRecoveryPatterns();
                        const recoveryHint = recoveryPatterns.length > 0
                            ? ` Proven recoveries: ${recoveryPatterns.map(p => `${p.failedTool}→${p.recoveryTool}`).join(', ')}`
                            : '';
                        tracker.emitEvent({
                            type: 'reasoning',
                            runId: tracker.getRun().runId,
                            text: `🛡️ COUNCIL: Strategy shifted to DEBUG. Mood: ${this.council.getMood()}. Flow: ${this.council.getFlowState()}.${errorMemory ? ' Known issues: ' + errorMemory : ''}${recoveryHint}`,
                            elapsedMs: tracker.elapsedMs()
                        });
                    } else if (councilStrategy === 'RESEARCH') {
                        tracker.emitEvent({
                            type: 'reasoning',
                            runId: tracker.getRun().runId,
                            text: `🔍 COUNCIL: Loop pattern detected. Strategy: RESEARCH. Injecting rethink prompt.`,
                            elapsedMs: tracker.elapsedMs()
                        });
                        messages.push({
                            role: "user",
                            content: "⚠️ COUNCIL ADVISORY: A repetitive tool pattern has been detected. Please PAUSE, reconsider your approach, and try a fundamentally different strategy. What alternative paths exist?"
                        });
                    }

                    // Intervention Protocol (Adaptive Threshold)
                    if (nextErrorCount >= adaptiveThreshold) {
                        messages.push({
                            role: "user",
                            content: `⚠️ SWARM REALIGNMENT: You have failed ${nextErrorCount} consecutive autonomous turns (threshold: ${adaptiveThreshold}, mood: ${this.council.getMood()}). Please STOP, analyze the error history, and list 3 alternative approaches before proceeding. Do NOT retry the same failed action.`
                        });
                        // Reset count after intervention to allow recovery
                        return await this.chatLoop(messages, tracker, saveHistory, signal, 0);
                    }

                    await saveHistory(tracker.getRun());
                    return await this.chatLoop(messages, tracker, saveHistory, signal, nextErrorCount);
                }
            }

            finalContent = typeof content === 'string' ? content : (content[0]?.text || "");

            // OBJECTIVE GUARDRAIL (Recursive Task Integrity)
            // Before we accept "finalContent" as the end, check if we have unfinished business.
            const pendingObjectives = tracker.getPendingObjectives();
            if (pendingObjectives.length > 0) {
                // If we are here, it means the model returned text (no tool calls) but objectives remain.
                // We must intervene and force a recursion unless we are too deep.

                // Safety: If we are already in an intervention loop (high error count) and still stuck, let it go to avoid infinite loops.
                // But generally, we want to push back.
                if (consecutiveErrorCount < this.council.getAdaptiveErrorThreshold() + 2) {
                    const pendingList = pendingObjectives.map(o => `- [ ] ${o.label}`).join('\n');
                    const interventionMsg = `⚠️ SYSTEM ALERT: You have submitted a final response, but the following objectives are still INCOMPLETE:\n${pendingList}\n\nPlease proceed with the next step to complete these objectives, or mark them as 'skipped' using 'update_run_objectives' if they are no longer relevant. Do NOT say goodbye until the work is verified complete.`;

                    messages.push({
                        role: "user",
                        content: interventionMsg
                    });

                    // Recurse with incremented error count to prevent infinite nagging
                    return await this.chatLoop(messages, tracker, saveHistory, signal, consecutiveErrorCount + 1);
                }
            }

            // PHASE 7: ACTIVE AUDITOR (Tool-Equipped Validator)
            // If objectives look fine, run a final validation pass with a fresh perspective.
            // Only do this if we haven't already been rejected significantly (to avoid infinite loops)
            // and if the content is substantial.
            if (consecutiveErrorCount < 3 && finalContent.length > 20) {
                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: "Invoking Quality Assurance Agent for deep verification...",
                    elapsedMs: tracker.elapsedMs()
                });

                const auditor = new MarieAuditor(this.provider, this.toolRegistry, this.approvalRequester, this.council);
                const rejectionReason = await auditor.audit(messages, tracker, saveHistory);

                if (rejectionReason) {
                    tracker.emitEvent({
                        type: 'reasoning',
                        runId: tracker.getRun().runId,
                        text: `Auditor Rejected: ${rejectionReason.substring(0, 50)}...`,
                        elapsedMs: tracker.elapsedMs()
                    });

                    messages.push({
                        role: "user",
                        content: `⚠️ AUDITOR FEEDBACK: Your work was REJECTED during final verification.\n\nReason: ${rejectionReason}\n\nPlease address this feedback immediately and provide the corrected solution.`
                    });
                    // Recurse with error count incremented to prevent infinite loops
                    return await this.chatLoop(messages, tracker, saveHistory, signal, consecutiveErrorCount + 1);
                }

                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: "Auditor Verified. ✨",
                    elapsedMs: tracker.elapsedMs()
                });

                // PHASE 9: THE SCRIBE (Deep Traceability)
                // Record Council snapshot to telemetry so Scribe has access
                tracker.getRun().councilSnapshot = this.council.getSnapshot();

                // Generate a final completion report with evidence.
                const scribe = new MarieScribe(this.provider, this.council);
                await scribe.generateReport(tracker);
            }

        } finally {
            // Cleanup: clear ephemeral UI states but DON'T mark completed here
            MarieGhostService.clearAll();
            dispatcher.clear();
        }

        // Only mark as completed if we actually reached the end of the chain
        tracker.setObjectiveStatus('execute_plan', 'completed');
        tracker.setObjectiveStatus('deliver_result', 'completed');
        tracker.emitProgressUpdate('Final response delivered.');

        // Phase 13: Victory Lap (Celebration Event)
        this.strategist.celebrateVictory(tracker);

        // Clear structural memory on completion
        await saveHistory(null);

        return finalContent;
    }

    /**
     * Builds a Council-aware directive message based on the current swarm state.
     * Injected before each AI thinking turn to guide behavior.
     */
    private buildCouncilDirective(snapshot: ReturnType<MarieCouncil['getSnapshot']>): string | null {
        // Energy-Efficient Directives: skip when running smooth
        // If strategy is EXECUTE, flow > 60, and no error hotspots, no directive needed
        const hotFiles = Object.entries(snapshot.errorHotspots).filter(([_, count]) => count >= 3);
        if (snapshot.strategy === 'EXECUTE' && snapshot.flowState > 60 && hotFiles.length === 0) {
            return null; // Smooth sailing — save tokens
        }

        const parts: string[] = [];

        // Strategy-based guidance
        if (snapshot.strategy === 'DEBUG') {
            parts.push('🛡️ COUNCIL MODE: DEBUG. Be cautious. Verify before acting. Read files before editing.');
        } else if (snapshot.strategy === 'RESEARCH') {
            parts.push('🔍 COUNCIL MODE: RESEARCH. Explore before editing. Use read tools to gather context first.');
        } else if (snapshot.strategy === 'HYPE') {
            parts.push('🔥 COUNCIL MODE: HYPE. You are on fire! Maintain velocity. Ship with confidence and precision.');
        }

        // Flow-based nudge
        if (snapshot.flowState < 30) {
            parts.push('⚠️ Low velocity detected. Simplify your approach. Consider smaller, safer steps.');
        }

        // Mood-based framing
        if (snapshot.mood === 'CAUTIOUS') {
            parts.push('Your mood is CAUTIOUS. Double-check before mutating files.');
        }

        // Error hotspot warning
        if (hotFiles.length > 0) {
            const hotList = hotFiles.map(([f, c]) => `${f} (${c} errors)`).join(', ');
            parts.push(`⚠️ Error hotspots: ${hotList}. Consider alternative approach for these files.`);
        }

        // Strategy timeline (show recent shifts for awareness)
        if (snapshot.strategyTimeline.length > 1) {
            const recent = snapshot.strategyTimeline.slice(-2);
            const timeline = recent.map(s => `${s.strategy} (${s.ago})`).join(' → ');
            parts.push(`📊 Recent strategy shifts: ${timeline}`);
        }

        // Session Score (composite grade replaces ad-hoc flow checks)
        const sessionScore = this.council.getSessionScore();
        parts.push(`📈 Session: ${sessionScore.grade} (${sessionScore.score}/100)`);

        // Session-score-based guidance
        if (sessionScore.grade === 'F') {
            parts.push('⚠️ Session in critical state. Simplify approach drastically. Take the smallest possible step.');
        } else if (sessionScore.grade === 'S') {
            parts.push('🌟 PEAK PERFORMANCE. You are operating at the highest level. Ship with absolute confidence.');
        }

        if (parts.length === 0) return null;
        return '[COUNCIL DIRECTIVE]\n' + parts.join('\n');
    }

    /**
     * Summarizes recent error messages from Council memory for inline feedback.
     */
    private getErrorMemorySummary(): string {
        const hotspots = this.council.getSnapshot().errorHotspots;
        const worstFiles = Object.entries(hotspots)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 2);

        if (worstFiles.length === 0) return '';

        const summaries: string[] = [];
        for (const [file, count] of worstFiles) {
            const msgs = this.council.getErrorMessages(file);
            const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1].substring(0, 80) : '';
            summaries.push(`${file}(${count}x${lastMsg ? ': ' + lastMsg : ''})`);
        }
        return summaries.join('; ');
    }
}
