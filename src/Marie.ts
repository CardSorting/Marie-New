import * as vscode from "vscode"
import { readFile, writeFile, listFiles, searchFiles, replaceInFile, deleteFile } from "./plumbing/filesystem/FileService"
import { executeCommand } from "./plumbing/system/TerminalService"
import { checkCodeHealth } from "./plumbing/analysis/CodeHealthService"
import { InteractionService } from "./services/InteractionService"
import { ContextManager } from "./infrastructure/ai/ContextManager"
import { ToolRegistry } from "./infrastructure/tools/ToolRegistry"
import { ConfigService } from "./infrastructure/config/ConfigService"
import { SYSTEM_PROMPT, KONMARI_PRINCIPLES, getLettingGoMessage } from "./prompts"
import { generateTidyChecklist, logGratitude, foldCode, cherishFile, generateJoyDashboard } from "./domain/joy/JoyTools"
import { getStagedDiff, logReflection } from "./plumbing/git/GitService"
import { JoyService } from "./services/JoyService"
import { AIProvider } from "./infrastructure/ai/AIProvider"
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

    constructor(
        joyService: JoyService
    ) {
        this.joyService = joyService
        this.config = new ConfigService()
        this.interactionService = new InteractionService()
        this.initializeProvider()
        this.toolRegistry = new ToolRegistry()
        this.registerTools()
        this.showStartupRitual()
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
        // ... (tools remain the same)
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
                await writeFile(args.path, args.content)
                return `File written to ${args.path}`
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
                await deleteFile(args.path)
                await logGratitude(`Discarded '${args.path}'`);
                return `File '${args.path}' has been discarded. ${getLettingGoMessage()}`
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
            execute: async (args) => await generateTidyChecklist(args.rootPath)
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
            execute: async (args) => await foldCode(args.path)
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
            execute: async (args) => await cherishFile(args.path)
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
            execute: async (args) => await getStagedDiff(args.cwd)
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
                await logReflection(args.message)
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
            execute: async (args) => await generateJoyDashboard(args.rootPath)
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
                this.joyService.setIntention(args.intention)
                return `Intention set: '${args.intention}'`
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
            execute: async (args) => await readFile(args.path)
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
            execute: async (args) => await executeCommand(args.command)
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
                const files = await listFiles(args.path)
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
            execute: async (args) => await searchFiles(args.query, args.path)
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
            execute: async (args) => await searchFiles(args.query, args.path)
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
            execute: async (args) => await replaceInFile(args.path, args.search, args.replace)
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
            execute: async (args) => await checkCodeHealth(args.path)
        })
    }

    async handleMessage(text: string): Promise<string> {
        this.initializeProvider()

        if (!this.provider) {
            return "Please set your API Key in VS Code Settings (Marie > Api Key or OpenRouter Api Key)."
        }

        this.messages.push({ role: "user", content: text })

        try {
            return await this.chatLoop()
        } catch (error: any) {
            return `Error communicating with AI: ${error.message}`
        }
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
            role: "assistant", content: [
                response.tool_use
                    ? { type: "tool_use", ...response.tool_use }
                    : { type: "text", text: response.content }
            ] as any
        })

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
                } catch (error: any) {
                    toolResult = `Error executing tool ${toolName}: ${error.message}`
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

            return await this.chatLoop()
        }

        return response.content
    }
}
