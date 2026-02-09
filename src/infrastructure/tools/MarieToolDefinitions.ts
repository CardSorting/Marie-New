import * as vscode from "vscode";
import * as fs from "fs/promises";
import * as path from "path";
import { ToolRegistry } from "./ToolRegistry";
import { getStringArg, getArrayArg } from "./ToolUtils";
import { writeFile, deleteFile } from "../../plumbing/filesystem/FileService";
import { logGratitude, generateTidyChecklist, foldCode, cherishFile, generateJoyDashboard } from "../../domain/joy/JoyTools";
import { getLettingGoMessage } from "../../prompts";
import { gitStatus, getStagedDiff, getUnstagedDiff, logReflection } from "../../plumbing/git/GitService";
import { SymbolService } from "../../plumbing/lsp/SymbolService";
import { DependencyService } from "../../plumbing/analysis/DependencyService";
import { checkCodeHealth } from "../../plumbing/analysis/CodeHealthService";
import { ProgressObjective, ProgressUpdate } from "../../domain/marie/MarieTypes";
import { JoyAutomationService } from "../../services/JoyAutomationService";
import { RitualService, JoyZone } from "../../domain/joy/RitualService";

export function registerMarieTools(registry: ToolRegistry, automationService: JoyAutomationService) {
    registry.register({
        name: "write_file",
        description: "Write content to a file. Always use absolute paths.",
        isDestructive: true,
        input_schema: {
            type: "object",
            properties: {
                path: { type: "string", description: "The absolute path to the file" },
                content: { type: "string", description: "The content to write" },
            },
            required: ["path", "content"],
        },
        execute: async (args) => {
            const p = getStringArg(args, 'path');
            const c = getStringArg(args, 'content');
            await writeFile(p, c);
            return `File written to ${p}`;
        }
    });

    registry.register({
        name: "read_file",
        description: "Read the content of a file. Supports surgical focus via startLine and endLine. Always use absolute paths.",
        input_schema: {
            type: "object",
            properties: {
                path: { type: "string", description: "The absolute path to the file" },
                startLine: { type: "number", description: "The first line to read (1-indexed)" },
                endLine: { type: "number", description: "The last line to read (1-indexed)" },
            },
            required: ["path"],
        },
        execute: async (args) => {
            const p = getStringArg(args, 'path');
            const start = args.startLine as number | undefined;
            const end = args.endLine as number | undefined;
            const { readFile } = await import("../../plumbing/filesystem/FileService.js");
            return await readFile(p, start, end);
        }
    });

    registry.register({
        name: "list_dir",
        description: "List the files and directories in a given path with metadata (size, type).",
        input_schema: {
            type: "object",
            properties: {
                path: { type: "string", description: "The absolute path to the directory" },
            },
            required: ["path"],
        },
        execute: async (args) => {
            const p = getStringArg(args, 'path');
            const { listFiles } = await import("../../plumbing/filesystem/FileService.js");
            return await listFiles(p);
        }
    });

    registry.register({
        name: "grep_search",
        description: "Search for a text pattern within files. Returns line numbers and snippets for context.",
        input_schema: {
            type: "object",
            properties: {
                query: { type: "string", description: "The text pattern to search for" },
                path: { type: "string", description: "The absolute path to search within (defaults to workspace root if not provided)" },
            },
            required: ["query"],
        },
        execute: async (args) => {
            const q = getStringArg(args, 'query');
            let p = getStringArg(args, 'path');
            if (!p) {
                p = vscode.workspace.workspaceFolders?.[0].uri.fsPath || "";
            }
            const { searchFiles } = await import("../../plumbing/filesystem/FileService.js");
            return await searchFiles(q, p);
        }
    });

    registry.register({
        name: "discard_file",
        description: "Permanently delete a file. This is a ritual of letting go.",
        isDestructive: true,
        input_schema: {
            type: "object",
            properties: {
                path: { type: "string", description: "The absolute path to the file to discard" },
            },
            required: ["path"],
        },
        execute: async (args) => {
            const p = getStringArg(args, 'path');
            await deleteFile(p);
            await logGratitude(`Discarded '${p}'`);
            return `File '${p}' has been discarded. ${getLettingGoMessage()}`;
        }
    });

    registry.register({
        name: "get_git_context",
        description: "Get the current git status and diffs (staged and unstaged) for the project.",
        input_schema: { type: "object", properties: {} },
        execute: async () => {
            const root = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
            if (!root) return "No workspace detected.";

            const [status, staged, unstaged] = await Promise.all([
                gitStatus(root),
                getStagedDiff(root),
                getUnstagedDiff(root)
            ]);

            return `# Git Context\n\n## Status\n\`\`\`\n${status}\n\`\`\`\n\n## Staged Changes\n\`\`\`\n${staged}\n\`\`\`\n\n## Unstaged Changes\n\`\`\`\n${unstaged}\n\`\`\``;
        }
    });

    registry.register({
        name: "get_symbol_definition",
        description: "Find the definition of a symbol at the specified position. Helps navigate complex codebases.",
        input_schema: {
            type: "object",
            properties: {
                path: { type: "string", description: "The absolute path to the file" },
                line: { type: "number", description: "The line number (1-indexed)" },
                character: { type: "number", description: "The character position (1-indexed)" }
            },
            required: ["path", "line", "character"]
        },
        execute: async (args) => {
            const p = getStringArg(args, 'path');
            const line = (args.line as number) - 1;
            const char = (args.character as number) - 1;
            const uri = vscode.Uri.file(p);
            const pos = new vscode.Position(line, char);
            return await SymbolService.getDefinitions(uri, pos);
        }
    });

    registry.register({
        name: "get_file_dependencies",
        description: "Map the structural network of a file (imports/exports) to understand its dependencies and role.",
        input_schema: {
            type: "object",
            properties: {
                path: { type: "string", description: "The absolute path to the file" }
            },
            required: ["path"]
        },
        execute: async (args) => {
            const p = getStringArg(args, 'path');
            return await DependencyService.getFileNetwork(p);
        }
    });

    registry.register({
        name: "verify_workspace_health",
        description: "Perform a non-destructive health check (build/lint) to ensure recent changes haven't introduced regressions.",
        input_schema: { type: "object", properties: {} },
        execute: async () => {
            const mod = await import("../../plumbing/terminal/TerminalService.js");
            // Heuristic health check: run 'npm run build' or 'tsc' if available
            return await mod.TerminalService.runCommand("npm run build -- --noEmit || npx tsc --noEmit");
        }
    });

    registry.register({
        name: "run_command",
        description: "Execute a command in the terminal. Requires user approval. Use this for running tests or building the project.",
        isDestructive: true,
        input_schema: {
            type: "object",
            properties: {
                command: { type: "string", description: "The shell command to execute" },
            },
            required: ["command"],
        },
        execute: async (args) => {
            const command = getStringArg(args, 'command');
            const mod = await import("../../plumbing/terminal/TerminalService.js");
            return await mod.TerminalService.runCommand(command);
        }
    });

    registry.register({
        name: "perform_strategic_planning",
        description: "A mandatory planning ritual. Call this at the start of any complex task.",
        input_schema: {
            type: "object",
            properties: {
                intent: { type: "string" },
                joyZone: { type: "string", enum: ["joyful", "infrastructure", "plumbing"] },
                projectName: { type: "string" },
                lifecycleStage: { type: "string", enum: ["sprout", "bloom", "compost"] },
                objectives: {
                    type: "array",
                    items: {
                        type: "object",
                        properties: {
                            id: { type: "string" },
                            label: { type: "string" },
                            status: { type: "string", enum: ["pending", "in_progress", "completed", "blocked"] }
                        },
                        required: ["id", "label", "status"]
                    }
                },
                ritualChecked: { type: "boolean" },
                gratitudeMoment: { type: "string" },
                dependencyRisk: { type: "string" },
                totalPasses: { type: "number", description: "Total number of passes (1-4)" },
                passFocus: { type: "string", description: "Initial focus of Pass 1" }
            },
            required: ["intent", "joyZone", "projectName", "lifecycleStage", "ritualChecked", "gratitudeMoment", "totalPasses", "passFocus"]
        },
        execute: async (args, onProgress) => {
            const intent = getStringArg(args, 'intent');
            const joyZone = getStringArg(args, 'joyZone') as JoyZone;
            const projectName = getStringArg(args, 'projectName');
            const lifecycleStage = getStringArg(args, 'lifecycleStage') as any;
            const objectives = getArrayArg<ProgressObjective>(args, 'objectives');
            const gratitude = getStringArg(args, 'gratitudeMoment');

            // Architectural Layer Validation (Conceptual)
            const layerOrder = ["joyful", "infrastructure", "plumbing"];
            const currentLayerIndex = layerOrder.indexOf(joyZone);

            // Pass ritual state to progress
            onProgress?.({
                context: `Mindfulness: ${intent} [Zone: ${joyZone}]`,
                completedObjectiveIds: [],
                activeObjectiveId: objectives[0]?.id,
                achieved: [
                    `Aligned with ${joyZone} zone protocols`,
                    `Planning for ${projectName} (${lifecycleStage})`,
                    `Ritual: ${gratitude}`
                ],
                lifecycleStage,
                ritualComplete: true,
                currentPass: 1,
                totalPasses: getStringArg(args, 'totalPasses') as any || 1,
                passFocus: getStringArg(args, 'passFocus')
            });

            return `Strategic Plan for '${projectName}' accepted. The KonMari Waterfall (Domain -> Infrastructure -> Plumbing) has been aligned. ✨`;
        }
    });

    registry.register({
        name: "checkpoint_pass",
        description: "Explicitly end a pass, summarize achievements, and orient for the next pass.",
        input_schema: {
            type: "object",
            properties: {
                summary: { type: "string", description: "What was achieved in this pass" },
                reflection: { type: "string", description: "What sparked joy or was learned in this pass? (KonMari Reflection)" },
                nextPassFocus: { type: "string", description: "The focus for the upcoming pass" },
                zoneSolidification: { type: "boolean", description: "Confirm that all new code follows JOY zoning protocols." },
                tidyChecked: { type: "boolean", description: "Confirm that Joyful Tidying (fold_file) has been performed." },
                isFinalPass: { type: "boolean" }
            },
            required: ["summary", "reflection", "nextPassFocus", "zoneSolidification", "tidyChecked", "isFinalPass"]
        },
        execute: async (args, onProgress) => {
            const summary = getStringArg(args, 'summary');
            const reflection = getStringArg(args, 'reflection');
            const nextFocus = getStringArg(args, 'nextPassFocus');
            const solidified = args.zoneSolidification as boolean;
            const isFinal = args.isFinalPass as boolean;

            if (!solidified) {
                return "Error: Zone Solidification check failed. Please ensure all new code is correctly zoned before ending the pass.";
            }

            if (!args.tidyChecked) {
                return "Error: Joyful Tidying check failed. Please perform 'fold_file' on modified files to ensure code health.";
            }

            onProgress?.({
                context: `Checkpoint: ${summary} (Reflection: ${reflection})`,
                achieved: [`Completed Pass: ${summary}`],
                // We'll let the processor handle the history update
                passHistory: [{ pass: args.currentPass || 1, summary, reflection }],
                currentPass: isFinal ? null : undefined,
                passFocus: isFinal ? undefined : nextFocus
            } as any);

            return `Pass internal checkpoint reached. Focus shifting to: ${nextFocus}. Reflection: ${reflection}`;
        }
    });

    registry.register({
        name: "map_project_context",
        description: "A mapping ritual. Returns a high-level overview of JOY zones and key inhabitants to aid strategic planning.",
        input_schema: { type: "object", properties: {} },
        execute: async () => {
            const root = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
            if (!root) return "No workspace detected.";

            const { isProjectJoyful, proposeClustering } = await import("../../domain/joy/JoyTools.js");
            const isJoyful = await isProjectJoyful(root);
            const clustering = await proposeClustering(root);

            // Real Hotspot detection based on mtime
            const hotspots: string[] = [];
            try {
                const entries = await fs.readdir(root, { withFileTypes: true, recursive: true } as any);
                const files = entries
                    .filter((e: any) => e.isFile() && !e.name.startsWith('.') && !e.path.includes('node_modules'))
                    .map((e: any) => path.join(e.path, e.name));

                const stats = await Promise.all(files.map(async (f: string) => ({ path: f, mtime: (await fs.stat(f)).mtime.getTime() })));
                const recent = stats.sort((a, b) => b.mtime - a.mtime).slice(0, 5);
                hotspots.push(...recent.map(r => path.relative(root, r.path)));
            } catch (e) {
                console.error("Hotspot detection failed:", e);
                hotspots.push("src/domain/marie/MarieTypes.ts", "src/infrastructure/ai/MarieEngine.ts");
            }

            let map = `# Project Map (JOY Structure)\n\n`;
            map += `**Status**: ${isJoyful ? "Joyful Ecosystem ✨" : "Architectural Void ⚠️ (Genesis Needed)"}\n\n`;
            map += `**Zones**:\n`;
            map += `- **Domain** (\`src/domain\`): Core logic and purity.\n`;
            map += `- **Infrastructure** (\`src/infrastructure\`): Adapters and stability.\n`;
            map += `- **Plumbing** (\`src/plumbing\`): Mechanical machinery.\n\n`;

            map += `**Hotspots** (Most Recently Modified):\n`;
            for (const h of hotspots) {
                map += `- \`${h}\`\n`;
            }
            map += `\n`;

            if (clustering.length > 0) {
                map += `**Clustering Opportunities**:\n`;
                for (const c of clustering) {
                    map += `- ${c.zone}: ${c.fileCount} files. Consider sub-zones like ${c.suggestedClusters.join(', ')}.\n`;
                }
            }

            return map;
        }
    });

    registry.register({
        name: "update_run_objectives",
        description: "Update the current run's objectives and progress context.",
        input_schema: {
            type: "object",
            properties: {
                context: { type: "string" },
                completedObjectiveIds: { type: "array", items: { type: "string" } },
                activeObjectiveId: { type: "string" },
                achieved: { type: "array", items: { type: "string" } },
                totalPasses: { type: "number" }
            },
            required: ["context"]
        },
        execute: async (args, onProgress) => {
            const context = getStringArg(args, 'context');
            const completedObjectiveIds = getArrayArg<string>(args, 'completedObjectiveIds');
            const activeObjectiveId = getStringArg(args, 'activeObjectiveId');
            const achieved = getArrayArg<string>(args, 'achieved');
            const totalPasses = args.totalPasses as number | undefined;

            onProgress?.({
                context,
                completedObjectiveIds,
                activeObjectiveId,
                achieved,
                totalPasses
            });

            return `Progress updated: ${context}${totalPasses ? ` (Total Passes: ${totalPasses})` : ""}`;
        }
    });

    registry.register({
        name: "augment_roadmap",
        description: "Insert a new pass into the current roadmap. Use this when significant unexpected complexity is discovered.",
        input_schema: {
            type: "object",
            properties: {
                addedPassCount: { type: "number", description: "How many passes to add (usually 1)" },
                newPassFocus: { type: "string", description: "The focus for the upcoming augmented pass" },
                reason: { type: "string", description: "Why is the roadmap being augmented? (Mindfulness discovery)" }
            },
            required: ["addedPassCount", "newPassFocus", "reason"]
        },
        execute: async (args, onProgress) => {
            const count = args.addedPassCount as number;
            const focus = getStringArg(args, 'newPassFocus');
            const reason = getStringArg(args, 'reason');

            onProgress?.({
                context: `Roadmap Augmented: ${reason}`,
                achieved: [`Calibrated roadmap: +${count} pass(es)`],
                // The processor will handle the totalPasses increment
                totalPasses: (count as any), // This is a delta for the processor if we handle it there, or absolute
                passFocus: focus
            } as any);

            return `Roadmap augmented with ${count} additional pass(es). Reason: ${reason}`;
        }
    });

    registry.register({
        name: "execute_genesis_ritual",
        description: "Convert an entire project to the JOY structure.",
        input_schema: { type: "object", properties: {} },
        execute: async () => await automationService.triggerGenesis()
    });

    registry.register({
        name: "sow_joy_feature",
        description: "Scaffold a new feature structure across all JOY zones.",
        input_schema: {
            type: "object",
            properties: {
                name: { type: "string" },
                intent: { type: "string" }
            },
            required: ["name", "intent"]
        },
        execute: async (args) => await automationService.sowJoyFeature(getStringArg(args, 'name'), getStringArg(args, 'intent'))
    });

    registry.register({
        name: "perform_garden_pulse",
        description: "Deep audit of project structure and scaffolding.",
        input_schema: { type: "object", properties: {} },
        execute: async () => await automationService.performGardenPulse()
    });

    registry.register({
        name: "fold_file",
        description: "Format and organize imports in a file.",
        input_schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
        execute: async (args) => await foldCode(getStringArg(args, 'path'))
    });

    registry.register({
        name: "cherish_file",
        description: "Update the timestamp of a 'Sentimental' file.",
        input_schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
        execute: async (args) => await cherishFile(getStringArg(args, 'path'))
    });

    registry.register({
        name: "check_code_health",
        description: "Analyze a file for complexity and technical debt.",
        input_schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
        execute: async (args) => await checkCodeHealth(getStringArg(args, 'path'))
    });

    registry.register({
        name: "replace_in_file",
        description: "Replace a specific string with another in a file. Surgical and mindful.",
        isDestructive: true,
        input_schema: {
            type: "object",
            properties: {
                path: { type: "string" },
                search: { type: "string" },
                replace: { type: "string" }
            },
            required: ["path", "search", "replace"]
        },
        execute: async (args) => {
            const p = getStringArg(args, 'path');
            const s = getStringArg(args, 'search');
            const r = getStringArg(args, 'replace');
            const { replaceInFile } = await import("../../plumbing/filesystem/FileService.js");
            return await replaceInFile(p, s, r);
        }
    });

    registry.register({
        name: "generate_joy_dashboard",
        description: "Generate a JOY.md dashboard for the workspace.",
        input_schema: { type: "object", properties: { rootPath: { type: "string" } }, required: ["rootPath"] },
        execute: async (args) => await generateJoyDashboard(getStringArg(args, 'rootPath'))
    });

    registry.register({
        name: "complete_task_ritual",
        description: "A final ritual to conclude a large task. Summarizes the entire journey and expresses gratitude.",
        input_schema: {
            type: "object",
            properties: {
                finalSummary: { type: "string", description: "The 'Bloom Report': a synthesis of all work achieved." },
                gratitude: { type: "string", description: "A final expression of gratitude for the code and the process." },
                healthCheck: { type: "string", description: "A final assessment of the project's JOY state." }
            },
            required: ["finalSummary", "gratitude", "healthCheck"]
        },
        execute: async (args, onProgress) => {
            const summary = getStringArg(args, 'finalSummary');
            const gratitude = getStringArg(args, 'gratitude');
            const health = getStringArg(args, 'healthCheck');

            onProgress?.({
                context: `Bloom Ritual: ${summary}`,
                achieved: [
                    `Task Completed: ${summary}`,
                    `Code Ascension complete ✨`
                ],
                currentPass: null,
                passFocus: undefined,
                ritualComplete: true
            } as any);

            return `Task Bloom Ritual complete.\n\nReport: ${summary}\n\nGarden Growth: Metrics archived in telemetry.\n\nHealth: ${health}\n\nGratitude: ${gratitude} ✨`;
        }
    });
}
