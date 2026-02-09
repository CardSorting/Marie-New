import * as vscode from 'vscode';

export class ConfigService {
    private static getConfig() {
        return vscode.workspace.getConfiguration("marie");
    }

    static getApiKey(): string | undefined {
        return this.getConfig().get<string>("apiKey");
    }

    static getOpenRouterApiKey(): string | undefined {
        return this.getConfig().get<string>("openrouterApiKey");
    }

    static getCerebrasApiKey(): string | undefined {
        return this.getConfig().get<string>("cerebrasApiKey");
    }

    static getAiProvider(): 'anthropic' | 'openrouter' | 'cerebras' {
        return this.getConfig().get<'anthropic' | 'openrouter' | 'cerebras'>("aiProvider", "anthropic");
    }

    static getModel(): string {
        return this.getConfig().get<string>("model", "claude-3-5-sonnet-20241022");
    }

    static getRequireApproval(): boolean {
        return this.getConfig().get<boolean>("requireApproval", true);
    }

    static getMaxContextTokens(): number {
        return this.getConfig().get<number>("maxContextTokens", 100000);
    }

    static getExcludedFiles(): string[] {
        const filesExclude = vscode.workspace.getConfiguration("files").get<Record<string, boolean>>("exclude", {});
        const userExclusions = Object.keys(filesExclude).filter(key => filesExclude[key]);

        const defaultExclusions = [
            'node_modules', 'dist', 'build', 'out', 'coverage', '.git', '.vscode', '.idea', '.DS_Store'
        ];

        return Array.from(new Set([...defaultExclusions, ...userExclusions]));
    }

    static getKeepRecentMessages(): number {
        return this.getConfig().get<number>("keepRecentMessages", 10);
    }

    static getTokensPerChar(): number {
        // Default to ~4 chars per token (0.25)
        return this.getConfig().get<number>("tokensPerChar", 0.25);
    }
}
