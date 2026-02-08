import * as vscode from "vscode";
import { ToolRegistry } from "./infrastructure/tools/ToolRegistry";
import { ConfigService } from "./infrastructure/config/ConfigService";
import { AnthropicProvider } from "./infrastructure/ai/AnthropicProvider";
import { OpenRouterProvider } from "./infrastructure/ai/OpenRouterProvider";
import { AIProvider } from "./infrastructure/ai/AIProvider";
import { MarieEngine } from "./infrastructure/ai/MarieEngine";
import { MarieProgressTracker } from "./infrastructure/ai/MarieProgressTracker";
import { MarieCallbacks, RunTelemetry } from "./domain/marie/MarieTypes";
import { registerMarieTools } from "./infrastructure/tools/MarieToolDefinitions";
import { JoyAutomationService } from "./services/JoyAutomationService";
import { JoyService } from "./services/JoyService";

export class Marie {
    private provider: AIProvider | undefined;
    private toolRegistry: ToolRegistry;
    private automationService: JoyAutomationService;
    private messages: any[] = [];

    constructor(private context: vscode.ExtensionContext, public readonly joyService: JoyService) {
        this.toolRegistry = new ToolRegistry();
        this.automationService = new JoyAutomationService(context, joyService);
        this.registerTools();
        this.loadHistory();
    }

    private registerTools() {
        registerMarieTools(this.toolRegistry, this.automationService);
    }

    private initializeProvider() {
        const type = ConfigService.getAiProvider();
        const apiKey = type === 'anthropic' ? ConfigService.getApiKey() : ConfigService.getOpenRouterApiKey();

        if (!apiKey) return;

        if (type === 'anthropic') {
            this.provider = new AnthropicProvider(apiKey);
        } else {
            this.provider = new OpenRouterProvider(apiKey);
        }
    }

    private async loadHistory() {
        this.messages = this.context.workspaceState.get<any[]>('marie.chatHistory') || [];
    }

    private async saveHistory(telemetry?: any) {
        if (this.messages.length > 50) {
            this.messages = this.messages.slice(this.messages.length - 50);
        }
        await this.context.workspaceState.update('marie.chatHistory', this.messages);
        if (telemetry !== undefined) {
            await this.context.workspaceState.update('marie.lastTelemetry', telemetry === null ? undefined : telemetry);
        }
    }

    public async handleMessage(text: string, callbacks?: MarieCallbacks): Promise<string> {
        this.initializeProvider();
        if (!this.provider) {
            return "Please configure your API Key in Settings (Marie > Api Key or OpenRouter Api Key). ✨";
        }

        const lastTelemetry = this.context.workspaceState.get<RunTelemetry>('marie.lastTelemetry');

        const run: RunTelemetry = {
            runId: `run_${Date.now()}`,
            startedAt: Date.now(),
            steps: 0,
            tools: 0,
            objectives: [
                { id: 'understand_request', label: 'Understand request', status: 'in_progress' },
                { id: 'execute_plan', label: 'Execute plan', status: 'pending' },
                { id: 'deliver_result', label: 'Deliver result', status: 'pending' }
            ],
            activeObjectiveId: 'understand_request',
            achieved: [],
            // Resume pass state if available
            currentPass: lastTelemetry?.currentPass,
            totalPasses: lastTelemetry?.totalPasses,
            passFocus: lastTelemetry?.passFocus,
            isResuming: !!lastTelemetry
        };

        const tracker = new MarieProgressTracker(callbacks, run);

        // Custom approval requester that bridges to the frontend
        const approvalRequester = async (name: string, input: any): Promise<boolean> => {
            return new Promise<boolean>((resolve) => {
                const requestId = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
                this.pendingApprovals.set(requestId, resolve);

                // Send approval request to frontend
                if (callbacks?.onEvent) {
                    callbacks.onEvent({
                        type: 'approval_request',
                        requestId,
                        toolName: name,
                        toolInput: input
                    } as any);
                }
            });
        };

        const engine = new MarieEngine(this.provider, this.toolRegistry, approvalRequester);

        tracker.emitEvent({ type: 'run_started', runId: run.runId, startedAt: run.startedAt });
        tracker.emitProgressUpdate('Thinking...');

        this.messages.push({ role: "user", content: text });
        await this.saveHistory();

        try {
            return await engine.chatLoop(this.messages, tracker, (t: any) => this.saveHistory(t));
        } catch (error) {
            tracker.emitEvent({ type: 'run_error', runId: run.runId, elapsedMs: tracker.elapsedMs(), message: String(error) });
            return `Error: ${error}`;
        }
    }

    // Map to store pending approval promises: requestId -> resolve function
    private pendingApprovals = new Map<string, (approved: boolean) => void>();

    public handleToolApproval(requestId: string, approved: boolean) {
        const resolve = this.pendingApprovals.get(requestId);
        if (resolve) {
            resolve(approved);
            this.pendingApprovals.delete(requestId);
        }
    }

    public async clearHistory() {
        this.messages = [];
        await this.saveHistory();
    }

    public async getModels() {
        this.initializeProvider();
        return this.provider?.listModels() || [];
    }
}
