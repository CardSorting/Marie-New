import { MarieProgressTracker } from "../core/MarieProgressTracker.js";
import { MarieCouncil, CouncilStrategy } from "../council/MarieCouncil.js";
import { MarieResponse } from "../core/MarieResponse.js";

export class MarieStrategist {
    private comboCount: number = 0;
    private isYoloMode: boolean = true; // Default to MarieYOLO Mode (Autonomous)
    private writeToolCount: number = 0; // Counts write-class tools for diagnostic pulse
    private lastWrittenFile: string | undefined; // Last file written for diagnostic pulse
    private lastToolTime: number = Date.now(); // For combo decay detection
    private lastToolWasFailure: boolean = false; // For error-aware hype suppression

    constructor(private council: MarieCouncil) { }

    /**
     * Toggles MarieYOLO Mode.
     */
    public setYoloMode(enabled: boolean) {
        this.isYoloMode = enabled;
    }

    /**
     * Checks if MarieYOLO Mode is active.
     */
    public get isYolo() {
        return this.isYoloMode;
    }

    /**
     * Hypes up the start of a task execution with high energy.
     */
    public hypeStart(tracker: MarieProgressTracker) {
        if (this.isYoloMode) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: "🚀 MarieYOLO MODE ACTIVE: Autonomous Agent Swarm Online.",
                elapsedMs: tracker.elapsedMs()
            });
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: "⚡ NO HUMAN OVERSIGHT REQUIRED. PROCEEDING WITH OBJECTIVES.",
                elapsedMs: tracker.elapsedMs()
            });
            return;
        }

        const openers = [
            "🚀 STARTING TASK SEQUENCE. LET'S BUILD! 🎸",
            "⚡ SYSTEMS ONLINE. PREPARING FOR HIGH VELOCITY! ⚡",
            "🎹 DROPPING THE BEAT. CODING COMMENCES NOW.",
            "🔥 FORGING CODE IN THE FIRES OF PRODUCTION! 🔥"
        ];
        const randomOpener = openers[Math.floor(Math.random() * openers.length)];

        tracker.emitEvent({
            type: 'reasoning',
            runId: tracker.getRun().runId,
            text: randomOpener,
            elapsedMs: tracker.elapsedMs()
        });

        tracker.emitEvent({
            type: 'reasoning',
            runId: tracker.getRun().runId,
            text: "⚡ Energy levels: MAXIMUM. Optimization: IMMINENT.",
            elapsedMs: tracker.elapsedMs()
        });
    }

    /**
     * Announces a tool start with contextual hype.
     */
    public announceToolStart(tracker: MarieProgressTracker, toolName: string, input?: any) {
        let hype = "";
        switch (toolName) {
            case 'write_to_file':
            case 'replace_file_content':
            case 'multi_replace_file_content':
                hype = this.isYoloMode ? "📝 AUTONOMOUS WRITE: Committing..." : "📝 COMMITTING TO DISK...";
                break;
            case 'run_command':
                hype = this.isYoloMode ? "🚀 AUTONOMOUS EXEC: Shell Command..." : "🚀 EXECUTING SHELL COMMAND...";
                break;
            case 'search_web':
                hype = this.isYoloMode ? "🌐 AGENT SCOUT: Scanning..." : "🌐 SCANNING THE ETHER...";
                break;
            case 'view_file':
            case 'read_file':
                hype = "👀 INGESTING CONTEXT...";
                break;
            case 'mcp_stripe_create_customer':
            case 'mcp_stripe_create_product':
                hype = "💳 MONEY MOVES...";
                break;
        }

        if (hype) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: hype,
                elapsedMs: tracker.elapsedMs()
            });
        }
    }

    /**
     * Determines if a tool call should be auto-approved.
     * Uses tiered risk assessment instead of a simple boolean.
     * Safe tools always auto-approve. Moderate tools auto-approve in YOLO.
     * Dangerous tools require high flow state + combo streak.
     */
    public async shouldAutoApprove(toolName: string, input: any): Promise<boolean> {
        // Tier 1: Safe (read-only, analysis) — always auto-approve
        const safeTier = [
            'read_file', 'view_file', 'list_dir', 'grep_search', 'search_web',
            'get_file_diagnostics', 'get_folder_structure', 'find_symbol_references',
            'get_file_dependencies', 'check_code_health', 'get_code_complexity',
            'get_file_history', 'get_symbol_definition', 'list_workspace_symbols',
            'get_workspace_joy_map', 'check_ripple_health', 'trace_data_flow',
            'predict_refactor_ripple', 'check_architectural_rules',
            'analyze_agent_telemetry', 'get_git_context', 'map_project_context',
            'pin_context', 'simulate_semantic_edit', 'extract_component_api',
            'generate_evolution_chronicle', 'audit_architectural_integrity',
            'propose_logic_clustering', 'diagnose_action_failure',
            'perform_strategic_planning', 'update_run_objectives',
            'augment_roadmap', 'checkpoint_pass', 'complete_task_ritual',
            'cherish_file', 'fold_file', 'run_test_suite', 'verify_workspace_health'
        ];
        if (safeTier.includes(toolName)) return true;

        // Not in YOLO mode? All non-safe tools require manual approval.
        if (!this.isYoloMode) return false;

        // Phase 6: Flow-Inhibited YOLO
        // If flow is critically low (< 20), disable auto-approval for non-safe tools.
        // Failure spirals require human huddles/oversight.
        const flow = this.council.getFlowState();
        if (flow < 20) {
            return false;
        }

        // Tier 2: Moderate (writes, commands) — auto-approve in YOLO mode
        const moderateTier = [
            'write_to_file', 'replace_file_content', 'multi_replace_file_content',
            'run_command', 'sprout_new_module', 'execute_semantic_rename',
            'execute_semantic_move', 'generate_migration_plan',
            'generate_architectural_decision'
        ];
        if (moderateTier.includes(toolName)) return true;

        // Tier 3: Dangerous (deletions, destructive) — require high flow + combo + speed
        const memory = this.council.getMemory();
        const avgSpeed = this.council.getAverageToolSpeed();
        const streak = this.council.getSuccessStreak();

        // Speed-weighted trust: fast execution + high streak = maximum trust
        if (memory.flowState > 80 && this.comboCount > 5) {
            return true; // Earned trust through sustained high performance
        }
        // Extra trust path: blazing speed + high streak even at moderate flow
        if (avgSpeed > 0 && avgSpeed < 1000 && streak > 10 && memory.flowState > 50) {
            return true; // Speed-earned trust
        }

        // Default: require manual approval for unknown/dangerous tools
        return false;
    }

    /**
     * Tracks a successful tool execution, increments combo, and checks speed.
     */
    public trackSuccess(tracker: MarieProgressTracker, toolName: string, durationMs: number) {
        // Combo Decay: halve combo if > 60s since last tool
        const timeSinceLast = Date.now() - this.lastToolTime;
        if (timeSinceLast > 60000 && this.comboCount > 0) {
            this.comboCount = Math.floor(this.comboCount / 2);
        }
        this.lastToolTime = Date.now();

        this.comboCount++;

        // Record success in Council for momentum detection
        this.council.recordSuccess();

        // Speed-Weighted Flow Delta
        let flowDelta = 10;
        if (durationMs < 500) flowDelta = 15;
        else if (durationMs < 2000) flowDelta = 10;
        else if (durationMs > 5000) flowDelta = 3;
        this.council.updateFlowState(flowDelta);

        // Speed Split Hype
        if (durationMs < 1000) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `⚡ INSTANT! (${durationMs}ms)`,
                elapsedMs: tracker.elapsedMs()
            });
        } else if (durationMs < 2000) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `🔥 FAST! (${durationMs}ms)`,
                elapsedMs: tracker.elapsedMs()
            });
        }

        // Combo Hype (flow-aware + adaptive milestones based on comboPeak)
        if (this.comboCount > 1) {
            let hypeMsg = "";
            if (this.comboCount === 2) hypeMsg = "DOUBLE KILL! ✌️";
            else if (this.comboCount === 3) hypeMsg = "TRIPLE KILL! 🎸";
            else if (this.comboCount === 5) hypeMsg = "RAMPAGE! 🔥";
            else if (this.comboCount === 10) hypeMsg = "GODLIKE! ⚡";
            else if (this.comboCount === 15) hypeMsg = "LEGENDARY! 👑";
            else if (this.comboCount === 20) hypeMsg = "BEYOND GODLIKE! 🌟";

            // Adaptive milestone: celebrate surpassing previous personal best
            const snapshot = this.council.getSnapshot();
            if (!hypeMsg && this.comboCount > 1 && this.comboCount === snapshot.comboPeak && this.comboCount > 5) {
                hypeMsg = `NEW PERSONAL BEST! 🏆 x${this.comboCount}`;
            }

            // Error-aware hype suppression: skip hype if previous tool was a failure (1-turn cooldown)
            if (hypeMsg && !this.lastToolWasFailure) {
                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: `COMBO x${this.comboCount}: ${hypeMsg} (${toolName})`,
                    elapsedMs: tracker.elapsedMs()
                });
            }
        }

        this.lastToolWasFailure = false;
    }

    /**
     * Resets the combo counter on failure and offers motivation.
     */
    public trackFailure(tracker: MarieProgressTracker, toolName?: string, filePath?: string) {
        if (this.comboCount > 0) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `⚠️ CMB-B-COMBO BREAKER! Streak x${this.comboCount} reset.`,
                elapsedMs: tracker.elapsedMs()
            });
        }

        // Record execution in Council with failure context
        if (toolName) {
            this.council.recordToolExecution(toolName, 0, false, filePath);
        }

        // Check for recovery hint
        if (toolName && filePath) {
            const hint = this.council.getRecoveryHint(toolName, filePath);
            if (hint) {
                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: hint,
                    elapsedMs: tracker.elapsedMs()
                });
            }
        }

        // Motivational Recovery
        const motivations = [
            "⚠️ DON'T PANIC. We go again.",
            "💥 Stumble detected. RECALIBRATING. Focus.",
            "🔧 Minor setback. SYSTEMS REROUTING.",
            "🛡️ HOLD THE LINE. Debugging in progress."
        ];
        const randomMotiv = motivations[Math.floor(Math.random() * motivations.length)];

        tracker.emitEvent({
            type: 'reasoning',
            runId: tracker.getRun().runId,
            text: randomMotiv,
            elapsedMs: tracker.elapsedMs()
        });

        this.comboCount = 0;
        this.lastToolWasFailure = true;
    }

    /**
     * Celebrates the successful completion of the entire run.
     */
    public celebrateVictory(tracker: MarieProgressTracker) {
        const flow = this.council.getFlowState();
        const streak = this.council.getSuccessStreak();

        // Flow-aware celebrations: higher flow = more epic message
        let celebrations: string[];
        if (flow >= 80 && streak >= 10) {
            celebrations = [
                `🌟 LEGENDARY RUN! Flow: ${flow}, Streak: ${streak}. Absolutely untouchable.`,
                `👑 PEAK PERFORMANCE! ${streak} consecutive wins at flow ${flow}. A masterpiece.`,
                `⚡ TRANSCENDENT! The swarm operated at maximum efficiency. Flow: ${flow}.`
            ];
        } else if (flow >= 50) {
            celebrations = [
                "🏆 VICTORY ACHIEVED! The code is clean, the tests are green.",
                "🌟 MISSION ACCOMPLISHED. Another flawless execution.",
                "🎸 THAT'S A WRAP! Adding another win to the scoreboard."
            ];
        } else {
            celebrations = [
                "✨ Done! It was tough, but we pushed through.",
                "🛡️ MISSION COMPLETE. Battle-tested and hardened.",
                "🔧 Finished! Learned some lessons along the way."
            ];
        }

        const randomCeleb = celebrations[Math.floor(Math.random() * celebrations.length)];
        tracker.emitEvent({
            type: 'reasoning',
            runId: tracker.getRun().runId,
            text: randomCeleb,
            elapsedMs: tracker.elapsedMs()
        });
    }

    private static readonly FILE_PATH_REGEX = /(?:src\/[\w\/\-\.]+\.\w+)/g;

    /**
     * HIVE MIND LOGIC:
     * Analyzes history and memory to inject tools BEFORE the model thinks.
     * This allows the swarm to be proactive (e.g. reading files, fixing errors).
     */
    public async injectProactiveTools(
        tracker: MarieProgressTracker,
        history: any[],
        pendingObjectiveCount: number = 0
    ): Promise<any[]> {
        if (!this.isYoloMode) return [];

        // Cool-down: suppress proactive injection after PANIC recovery
        if (this.council.isInCoolDown()) return [];

        const memory = this.council.getMemory();
        const toolsToInject: any[] = [];

        // Find the last assistant message by scanning backward (avoids copying + reversing the entire array)
        let lastAssistantMsg: any = undefined;
        for (let i = history.length - 1; i >= 0; i--) {
            if (history[i].role === 'assistant') { lastAssistantMsg = history[i]; break; }
        }

        // Heuristic 1: Context Recovery
        // If the last assistant message mentions a file path we haven't recently read, pre-read it.
        if (lastAssistantMsg) {
            const response = MarieResponse.wrap(lastAssistantMsg.content);
            const content = response.getText();

            // Extract file paths from the text (simple heuristic: anything that looks like src/...)
            const mentions = content.match(MarieStrategist.FILE_PATH_REGEX) || [];
            for (const filePath of mentions.slice(0, 2)) { // Max 2 pre-reads
                if (!this.council.hasRecentlyRead(filePath)) {
                    toolsToInject.push({
                        name: 'read_file',
                        input: { path: filePath },
                        reason: `Context Recovery: Pre-reading ${filePath}`
                    });
                }
            }
        }

        // Heuristic 2: Error Hotspot Defense
        // If the current active file has error hotspot count >= 2, run diagnostics first.
        const activeFile = tracker.getRun().activeFilePath;
        if (activeFile && this.council.getErrorCount(activeFile) >= 2) {
            toolsToInject.push({
                name: 'get_file_diagnostics',
                input: { path: activeFile },
                reason: `Error Hotspot Defense: ${activeFile} has ${this.council.getErrorCount(activeFile)} recent errors`
            });
        }

        // Heuristic 3: Auto-Checkpoint / Streak Suggestion
        // At combo ≥ 8, suggest checkpointing. At ≥ 15, strongly recommend committing.
        if (this.comboCount >= 15 && memory.flowState > 60) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `🔒 STREAK LOCK: ${this.comboCount} consecutive wins! STRONGLY recommend checkpointing before the streak breaks.`,
                elapsedMs: tracker.elapsedMs()
            });
        } else if (this.comboCount >= 8 && memory.flowState > 70) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `💾 HIGH VELOCITY CHECKPOINT: ${this.comboCount} consecutive successes at flow ${memory.flowState}. Consider committing.`,
                elapsedMs: tracker.elapsedMs()
            });
        }

        // Heuristic 4: Stale Context Guard
        // If the last file context is > 5 tool calls old, suggest re-reading it.
        const recentFiles = this.council.getRecentFiles();
        const toolHistory = this.council.getToolHistory();
        if (recentFiles.length > 0 && toolHistory.length > 5) {
            const lastFile = recentFiles[recentFiles.length - 1];
            // Check if any read tool appeared in the last 5 tool calls
            const last5 = toolHistory.slice(-5);
            const hasRecentRead = last5.some(t => ['read_file', 'view_file'].includes(t));
            if (!hasRecentRead && lastFile) {
                toolsToInject.push({
                    name: 'read_file',
                    input: { path: lastFile },
                    reason: `Stale Context Guard: Re-reading ${lastFile} (no reads in last 5 tools)`
                });
            }
        }

        // Heuristic 5: Diagnostic Pulse
        // After every 5th write-class tool, inject diagnostics on the last written file.
        if (this.writeToolCount > 0 && this.writeToolCount % 5 === 0 && this.lastWrittenFile) {
            toolsToInject.push({
                name: 'get_file_diagnostics',
                input: { path: this.lastWrittenFile },
                reason: `Diagnostic Pulse: Auto-checking ${this.lastWrittenFile} after ${this.writeToolCount} writes`
            });
        }

        // Heuristic 6: Tunnel Vision Detection
        const tunnelWarning = this.council.detectTunnelVision(pendingObjectiveCount);
        if (tunnelWarning) {
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: tunnelWarning,
                elapsedMs: tracker.elapsedMs()
            });
        }

        // Heuristic 7: Predictive Failure Guard (ALL write-class tools)
        const writeTools = ['replace_file_content', 'write_to_file', 'multi_replace_file_content', 'run_command'];
        if (lastAssistantMsg && memory.lastActiveFile) {
            for (const wt of writeTools) {
                const prediction = this.council.predictFailure(wt, memory.lastActiveFile);
                if (prediction) {
                    tracker.emitEvent({
                        type: 'reasoning',
                        runId: tracker.getRun().runId,
                        text: prediction,
                        elapsedMs: tracker.elapsedMs()
                    });
                    break; // Only emit one prediction per turn
                }
            }
        }

        // Heuristic 8: Write-Burst Detection
        // If 3+ writes happened in the last 5 tool calls without any reads, force a read
        const recent5 = this.council.getToolHistory().slice(-5);
        const recentWrites = recent5.filter(t => ['write_to_file', 'replace_file_content', 'multi_replace_file_content'].includes(t));
        const recentReads = recent5.filter(t => ['read_file', 'view_file', 'get_file_diagnostics'].includes(t));
        if (recentWrites.length >= 3 && recentReads.length === 0 && this.lastWrittenFile) {
            toolsToInject.push({
                name: 'view_file',
                input: { path: this.lastWrittenFile },
                reason: `Write-Burst Guard: ${recentWrites.length} writes without a read. Verifying ${this.lastWrittenFile}`
            });
            tracker.emitEvent({
                type: 'reasoning',
                runId: tracker.getRun().runId,
                text: `👁️ WRITE-BURST: ${recentWrites.length} consecutive writes detected. Forcing verification read.`,
                elapsedMs: tracker.elapsedMs()
            });
        }

        // Heuristic 9: Creative Muse (Stagnation Detection)
        // If tool history shows 8+ calls with < 2 unique tools, inject an exploratory tool.
        if (toolHistory.length >= 8) {
            const last8 = toolHistory.slice(-8);
            const unique = new Set(last8).size;
            if (unique < 2) {
                const exploratoryTools = ['grep_search', 'list_dir', 'get_file_diagnostics'];
                const rec = exploratoryTools[Math.floor(Math.random() * exploratoryTools.length)];
                tracker.emitEvent({
                    type: 'reasoning',
                    runId: tracker.getRun().runId,
                    text: `🎨 CREATIVE MUSE: Stagnation detected (${unique} unique tools in last 8). Suggesting ${rec} for fresh context.`,
                    elapsedMs: tracker.elapsedMs()
                });
                // Suggesting via reasoning, but not forcing injection here yet 
                // to let the model decide unless we're in a critical loop.
            }
        }

        return toolsToInject;
    }

    /**
     * Phase 6: Objective Ranker
     * Sorts pending objectives by proximity to the current active file path.
     * Encourages logical clustering of work.
     */
    public rankObjectivesByProximity(objectives: any[], activeFile: string | undefined): any[] {
        if (!activeFile) return objectives;

        return [...objectives].sort((a, b) => {
            const getScore = (label: string) => {
                const common = this.getCommonPrefixLength(activeFile, label);
                return common;
            };
            return getScore(b.label) - getScore(a.label);
        });
    }

    private getCommonPrefixLength(s1: string, s2: string): number {
        let i = 0;
        while (i < s1.length && i < s2.length && s1[i] === s2[i]) i++;
        return i;
    }

    /**
     * Assesses the current turn by feeding tool history and error count to the Council.
     * Returns the Council's recommended strategy for the Engine to act on.
     */
    public assessTurn(errorCount: number): CouncilStrategy {
        const toolHistory = this.council.getToolHistory();
        const strategy = this.council.assessHealth(toolHistory, errorCount);

        // Mood auto-correction based on flow
        const flow = this.council.getFlowState();
        if (flow < 30) {
            this.council.setMood('CAUTIOUS');
        } else if (flow > 80) {
            this.council.setMood('AGGRESSIVE');
        } else if (flow >= 30 && flow <= 50) {
            this.council.setMood('INQUISITIVE');
        } else if (flow > 50 && strategy === 'HYPE') {
            this.council.setMood('ZEN'); // HYPE + high flow = zen confidence
        }

        return strategy;
    }

    /**
     * Records the last written file for diagnostic pulse tracking.
     */
    public recordWrite(filePath: string) {
        this.lastWrittenFile = filePath;
        this.writeToolCount++;
    }

    /**
     * Gets the current combo count (for external consumers).
     */
    public getComboCount(): number {
        return this.comboCount;
    }
}
