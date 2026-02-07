import { ToolRegistry } from "./ToolRegistry";
import { getStringArg, getArrayArg } from "./ToolUtils";
import { writeFile, deleteFile } from "../../plumbing/filesystem/FileService";
import { logGratitude, generateTidyChecklist, foldCode, cherishFile, generateJoyDashboard } from "../../domain/joy/JoyTools";
import { getLettingGoMessage } from "../../prompts";
import { getStagedDiff, logReflection } from "../../plumbing/git/GitService";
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
                dependencyRisk: { type: "string" }
            },
            required: ["intent", "joyZone", "projectName", "lifecycleStage", "ritualChecked", "gratitudeMoment"]
        },
        execute: async (args, onProgress) => {
            const intent = getStringArg(args, 'intent');
            const joyZone = getStringArg(args, 'joyZone') as JoyZone;
            const projectName = getStringArg(args, 'projectName');
            const lifecycleStage = getStringArg(args, 'lifecycleStage') as any;
            const objectives = getArrayArg<ProgressObjective>(args, 'objectives');
            const gratitude = getStringArg(args, 'gratitudeMoment');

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
                ritualComplete: true
            });

            return `Strategic Plan for '${projectName}' accepted. Thank you for your mindfulness. ✨`;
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
                achieved: { type: "array", items: { type: "string" } }
            },
            required: ["context"]
        },
        execute: async (args, onProgress) => {
            const context = getStringArg(args, 'context');
            const completedObjectiveIds = getArrayArg<string>(args, 'completedObjectiveIds');
            const activeObjectiveId = getStringArg(args, 'activeObjectiveId');
            const achieved = getArrayArg<string>(args, 'achieved');

            onProgress?.({
                context,
                completedObjectiveIds,
                activeObjectiveId,
                achieved
            });

            return `Progress updated: ${context}`;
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
}
