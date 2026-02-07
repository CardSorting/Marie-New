import * as vscode from "vscode"
import * as path from "path"
import { readFile, writeFile, listFiles, searchFiles, replaceInFile, deleteFile } from "./plumbing/filesystem/FileService"
import { executeCommand } from "./plumbing/system/TerminalService"
import { checkCodeHealth } from "./plumbing/analysis/CodeHealthService"
import { InteractionService } from "./services/InteractionService"
import { ContextManager } from "./infrastructure/ai/ContextManager"
import { ToolRegistry } from "./infrastructure/tools/ToolRegistry"
import { ConfigService } from "./infrastructure/config/ConfigService"
import { SYSTEM_PROMPT, KONMARI_PRINCIPLES, getLettingGoMessage } from "./prompts"
import { generateTidyChecklist, logGratitude, foldCode, cherishFile, generateJoyDashboard, ensureJoyZoningFolders, autoZonePath, proposeReorganization, synthesizeZoneManuals, executeRestoration } from "./domain/joy/JoyTools"
import { getStagedDiff, logReflection } from "./plumbing/git/GitService"
import { JoyService } from "./services/JoyService"
import { JoyAutomationService } from "./services/JoyAutomationService"
import { AIProvider } from "./infrastructure/ai/AIProvider"
import { getErrorMessage } from "./plumbing/utils/ErrorUtils"
import { getStringArg, getArrayArg } from "./infrastructure/tools/ToolUtils"
import { AnthropicProvider } from "./infrastructure/ai/AnthropicProvider"
import { OpenRouterProvider } from "./infrastructure/ai/OpenRouterProvider"
import Anthropic from "@anthropic-ai/sdk"

export class Marie {
    private provider: AIProvider | null = null
    private messages: Anthropic.MessageParam[] = []
    private toolRegistry: ToolRegistry
    private config: ConfigService
    private interactionService: InteractionService
    public readonly joyService: JoyService
    public readonly automationService: JoyAutomationService

    constructor(
        private readonly context: vscode.ExtensionContext,
        joyService: JoyService
    ) {
        this.joyService = joyService
        this.messages = context.workspaceState.get<Anthropic.MessageParam[]>('marie.chatHistory') || []
        this.config = new ConfigService()
        this.interactionService = new InteractionService()
        this.automationService = new JoyAutomationService(this.joyService['context'], this.joyService)
        this.initializeProvider()
        this.toolRegistry = new ToolRegistry()
        this.registerTools()
        this.showStartupRitual()
        this.ensureStructure()
    }

    private async ensureStructure() {
        const root = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
        if (root) {
            await ensureJoyZoningFolders(root);
        }
    }

    private showStartupRitual() {
        const principle = KONMARI_PRINCIPLES[Math.floor(Math.random() * KONMARI_PRINCIPLES.length)];
        vscode.window.setStatusBarMessage(`Marie: ${principle}`, 10000);
    }

    private initializeProvider() {
        const providerType = ConfigService.getAiProvider()
        if (providerType === 'openrouter') {
            const apiKey = ConfigService.getOpenRouterApiKey()
            if (apiKey) {
                this.provider = new OpenRouterProvider(apiKey)
            }
        } else {
            const apiKey = ConfigService.getApiKey()
            if (apiKey) {
                this.provider = new AnthropicProvider(apiKey)
            }
        }
    }

    private registerTools() {
        // Register all callable tools exposed to the AI runtime.
        this.toolRegistry.register({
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
                await writeFile(p, c)
                return `File written to ${p}`
            }
        })

        this.toolRegistry.register({
            name: "discard_file",
            description: "Permanently delete a file. This is a ritual of letting go. You must express gratitude for the file's service.",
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
                await deleteFile(p)
                await logGratitude(`Discarded '${p}'`);
                return `File '${p}' has been discarded. ${getLettingGoMessage()}`
            }
        })

        this.toolRegistry.register({
            name: "generate_tidy_checklist",
            description: "Scan the codebase and generate a TIDYING.md checklist based on KonMari categories (Clothes/Source, Papers/Docs, Komono/Config).",
            input_schema: {
                type: "object",
                properties: {
                    rootPath: { type: "string", description: "The root directory to scan" },
                },
                required: ["rootPath"],
            },
            execute: async (args) => {
                const rp = getStringArg(args, 'rootPath');
                return await generateTidyChecklist(rp);
            }
        })

        this.toolRegistry.register({
            name: "fold_file",
            description: "Fold the code (Format & Organize Imports). Do this to show respect for the code you choose to keep.",
            isDestructive: true,
            input_schema: {
                type: "object",
                properties: {
                    path: { type: "string", description: "The absolute path to the file to fold" },
                },
                required: ["path"],
            },
            execute: async (args) => {
                const p = getStringArg(args, 'path');
                return await foldCode(p);
            }
        })

        this.toolRegistry.register({
            name: "cherish_file",
            description: "Cherish a file that is 'Sentimental' (old) but still sparks joy. This updates its timestamp.",
            isDestructive: false,
            input_schema: {
                type: "object",
                properties: {
                    path: { type: "string", description: "The absolute path to the file to cherish" },
                },
                required: ["path"],
            },
            execute: async (args) => {
                const p = getStringArg(args, 'path');
                return await cherishFile(p);
            }
        })

        this.toolRegistry.register({
            name: "generate_joyful_commit_message",
            description: "Get the staged git diff to generate a joyful commit message. The message should focus on value and gratitude. Pattern: '[Type]: [Summary] [Emoji]'",
            input_schema: {
                type: "object",
                properties: {
                    cwd: { type: "string", description: "The current working directory (usually workspace root)" },
                },
                required: ["cwd"],
            },
            execute: async (args) => {
                const c = getStringArg(args, 'cwd');
                return await getStagedDiff(c);
            }
        })

        this.toolRegistry.register({
            name: "log_reflection",
            description: "Log a personal reflection or idea to JOURNAL.md.",
            input_schema: {
                type: "object",
                properties: {
                    message: { type: "string", description: "The reflection to log" },
                },
                required: ["message"],
            },
            execute: async (args) => {
                const m = getStringArg(args, 'message');
                await logReflection(m)
                return "Reflection logged to JOURNAL.md. 📓"
            }
        })

        this.toolRegistry.register({
            name: "generate_joy_dashboard",
            description: "Generate JOY.md, a dashboard of your workspace's joy score, 'Hall of Fame' files, and recent reflections.",
            input_schema: {
                type: "object",
                properties: {
                    rootPath: { type: "string", description: "The root directory to scan" },
                },
                required: ["rootPath"],
            },
            execute: async (args) => {
                const rp = getStringArg(args, 'rootPath');
                return await generateJoyDashboard(rp);
            }
        })

        this.toolRegistry.register({
            name: "set_intention",
            description: "Set a session intention (e.g., 'Focus on Simplicity') to be displayed in the Status Bar.",
            input_schema: {
                type: "object",
                properties: {
                    intention: { type: "string", description: "The intention to set" },
                },
                required: ["intention"],
            },
            execute: async (args) => {
                const i = getStringArg(args, 'intention');
                this.joyService.setIntention(i)
                return `Intention set: '${i}'`
            }
        })

        this.toolRegistry.register({
            name: "read_file",
            description: "Read content from a file. Always use absolute paths.",
            input_schema: {
                type: "object",
                properties: {
                    path: { type: "string", description: "The absolute path to the file" },
                },
                required: ["path"],
            },
            execute: async (args) => {
                const p = getStringArg(args, 'path');
                return await readFile(p);
            }
        })

        this.toolRegistry.register({
            name: "execute_command",
            description: "Execute a shell command (stdout/stderr captured). Use this to run tests, list directories, or other system operations.",
            isDestructive: true,
            input_schema: {
                type: "object",
                properties: {
                    command: { type: "string", description: "The command to execute" },
                },
                required: ["command"],
            },
            execute: async (args) => {
                const c = getStringArg(args, 'command');
                return await executeCommand(c);
            }
        })

        this.toolRegistry.register({
            name: "list_files",
            description: "List files in a directory.",
            input_schema: {
                type: "object",
                properties: {
                    path: { type: "string", description: "The directory path" },
                },
                required: ["path"],
            },
            execute: async (args) => {
                const p = getStringArg(args, 'path');
                const files = await listFiles(p)
                return JSON.stringify(files)
            }
        })

        this.toolRegistry.register({
            name: "search_files",
            description: "Search for a string in files within a directory (recursive). Returns list of matching files.",
            input_schema: {
                type: "object",
                properties: {
                    query: { type: "string", description: "The string to search for" },
                    path: { type: "string", description: "The directory to search in" },
                },
                required: ["query", "path"],
            },
            execute: async (args) => {
                const q = getStringArg(args, 'query');
                const p = getStringArg(args, 'path');
                return await searchFiles(q, p);
            }
        })

        this.toolRegistry.register({
            name: "replace_in_file",
            description: "Replace occurrences of a string in a specific file. Be careful with this.",
            isDestructive: true,
            input_schema: {
                type: "object",
                properties: {
                    path: { type: "string", description: "The file path" },
                    search: { type: "string", description: "The exact string to replace" },
                    replace: { type: "string", description: "The replacement string" },
                },
                required: ["path", "search", "replace"],
            },
            execute: async (args) => {
                const p = getStringArg(args, 'path');
                const s = getStringArg(args, 'search');
                const r = getStringArg(args, 'replace');
                return await replaceInFile(p, s, r);
            }
        })

        this.toolRegistry.register({
            name: "organize_joy_zones",
            description: "Sweep the project and relocate files into their proper JOY zones (domain, infrastructure, plumbing) based on their contents and purpose.",
            isDestructive: true,
            input_schema: {
                type: "object",
                properties: {
                    reason: { type: "string", description: "The reason for this reorganization" }
                },
                required: ["reason"]
            },
            execute: async (args) => {
                const root = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
                if (!root) return "No workspace detected.";

                const proposals = await proposeReorganization(root);
                if (proposals.length === 0) return "The project structure perfectly reflects the JOY concept. ✨";

                let output = "I have identified several opportunities to refine our structure:\n\n";
                proposals.forEach(p => {
                    output += `- **${p.file}**: Move to \`${p.suggestedPath}\`\n  *Reason*: ${p.reason}\n\n`;
                });
                output += "Would you like me to apply these changes? Use the `apply_joy_relocation` tool to proceed.";
                return output;
            }
        })

        this.toolRegistry.register({
            name: "apply_joy_relocation",
            description: "Apply a proposed JOY relocation move.",
            isDestructive: true,
            input_schema: {
                type: "object",
                properties: {
                    plans: {
                        type: "array",
                        items: {
                            type: "object",
                            properties: {
                                from: { type: "string" },
                                to: { type: "string" }
                            },
                            required: ["from", "to"]
                        }
                    }
                },
                required: ["plans"]
            },
            execute: async (args: Record<string, unknown>) => {
                const plans = getArrayArg<{ from: string, to: string }>(args, 'plans');
                const root = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
                if (!root) return "No workspace detected.";

                for (const plan of plans) {
                    try {
                        const oldPath = path.join(root, plan.from);
                        const newPath = path.join(root, plan.to);
                        await vscode.workspace.fs.rename(vscode.Uri.file(oldPath), vscode.Uri.file(newPath), { overwrite: true });
                    } catch (error: unknown) {
                        return `Error relocating ${plan.from}: ${getErrorMessage(error)}`;
                    }
                }
                return `Relocation complete. The garden is now in order. 🌸`;
            }
        })

        this.toolRegistry.register({
            name: "restore_project_order",
            description: "Automatically batch-relocate all files to their proper JOY zones. Use with caution.",
            isDestructive: true,
            input_schema: {
                type: "object",
                properties: {
                    reason: { type: "string", description: "The reason for this deep restoration" }
                },
                required: ["reason"]
            },
            execute: async (args) => {
                const root = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
                if (!root) return "No workspace detected.";
                const result = await executeRestoration(root);
                await this.joyService.addAchievement(`Executed a Great Restoration: ${args.reason} ✨`, 100);
                return result;
            }
        })

        this.toolRegistry.register({
            name: "synthesize_zone_manuals",
            description: "Automatically update README files in each zone to reflect their current contents and purpose.",
            input_schema: {
                type: "object",
                properties: {}
            },
            execute: async () => {
                const root = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
                if (!root) return "No workspace detected.";
                return await synthesizeZoneManuals(root);
            }
        })

        this.toolRegistry.register({
            name: "execute_genesis_ritual",
            description: "Convert an entire project to the JOY structure. Proactively moves files to their designated zones. 🌊✨",
            input_schema: {
                type: "object",
                properties: {}
            },
            execute: async () => {
                return await this.automationService.triggerGenesis();
            }
        });

        this.toolRegistry.register({
            name: "sow_joy_feature",
            description: "Scaffold a new feature structure across all JOY zones (Domain, Infrastructure, Plumbing). 🌱",
            input_schema: {
                type: "object",
                properties: {
                    name: { type: "string", description: "The name of the feature (e.g. 'auth', 'user_profile')" },
                    intent: { type: "string", description: "The architectural intent of this feature." }
                },
                required: ["name", "intent"]
            },
            execute: async (args) => {
                const n = getStringArg(args, 'name');
                const i = getStringArg(args, 'intent');
                return await this.automationService.sowJoyFeature(n, i);
            }
        });

        this.toolRegistry.register({
            name: "perform_garden_pulse",
            description: "Deep audit of project structure and scaffolding. Proactively checks for structural drift and migration needs.",
            input_schema: {
                type: "object",
                properties: {}
            },
            execute: async () => {
                return await this.automationService.performGardenPulse();
            }
        })

        this.toolRegistry.register({
            name: "check_code_health",
            description: "Analyze a file for complexity, TODOs, and 'any' types. Returns a health report.",
            input_schema: {
                type: "object",
                properties: {
                    path: { type: "string", description: "The absolute path to the file" },
                },
                required: ["path"],
            },
            execute: async (args) => {
                const p = getStringArg(args, 'path');
                return await checkCodeHealth(p);
            }
        })
    }

    async handleMessage(text: string): Promise<string> {
        this.initializeProvider()

        if (!this.provider) {
            return "Please set your API Key in VS Code Settings (Marie > Api Key or OpenRouter Api Key)."
        }

        this.messages.push({ role: "user", content: text })
        await this.saveHistory()

        try {
            return await this.chatLoop()
        } catch (error: unknown) {
            return `Error communicating with AI: ${getErrorMessage(error)}`
        }
    }

    private async saveHistory() {
        // Keep last 50 messages to prevent workspaceState bloat
        if (this.messages.length > 50) {
            this.messages = this.messages.slice(this.messages.length - 50)
        }
        await this.context.workspaceState.update('marie.chatHistory', this.messages)
    }

    public async clearHistory() {
        this.messages = []
        await this.context.workspaceState.update('marie.chatHistory', [])
    }

    async getModels(): Promise<{ id: string, name: string }[]> {
        this.initializeProvider()
        if (!this.provider) return []
        return await this.provider.listModels()
    }

    private async chatLoop(): Promise<string> {
        if (!this.provider) throw new Error("AI provider not initialized")

        this.messages = await ContextManager.manage(this.messages, this.provider)

        const response = await this.provider.createMessage({
            model: ConfigService.getModel(),
            max_tokens: 1024,
            messages: this.messages,
            system: SYSTEM_PROMPT,
            tools: this.toolRegistry.getTools(),
        })

        this.messages.push({
            role: "assistant",
            content: response.tool_use
                ? [{ type: "tool_use", ...response.tool_use } as Anthropic.ToolUseBlockParam]
                : response.content
        })
        await this.saveHistory()

        if (response.tool_use) {
            const toolName = response.tool_use.name
            const toolInput = response.tool_use.input
            let toolResult = ""

            const toolDef = this.toolRegistry.getTool(toolName)
            let allowed = true

            if (toolDef?.isDestructive) {
                allowed = await InteractionService.requestPermission(toolName, toolInput)
            }

            if (!allowed) {
                toolResult = "User denied permission for this action."
            } else {
                try {
                    toolResult = await this.toolRegistry.execute(toolName, toolInput)
                } catch (error: unknown) {
                    toolResult = `Error executing tool ${toolName}: ${getErrorMessage(error)}`
                }
            }

            this.messages.push({
                role: "user",
                content: [
                    {
                        type: "tool_result",
                        tool_use_id: response.tool_use.id,
                        content: toolResult,
                    },
                ],
            })
            await this.saveHistory()

            return await this.chatLoop()
        }

        return response.content
    }
}
