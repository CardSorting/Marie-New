export interface ToolDefinition {
    name: string;
    description: string;
    input_schema: object;
    isDestructive?: boolean;
    execute: (args: any) => Promise<string>;
}

export class ToolRegistry {
    private tools: Map<string, ToolDefinition> = new Map();

    register(tool: ToolDefinition) {
        this.tools.set(tool.name, tool);
    }

    getTool(name: string): ToolDefinition | undefined {
        return this.tools.get(name);
    }

    getTools(): any[] {
        return Array.from(this.tools.values()).map(t => ({
            name: t.name,
            description: t.description,
            input_schema: t.input_schema
        }));
    }

    async execute(name: string, args: any): Promise<string> {
        const tool = this.tools.get(name);
        if (!tool) {
            throw new Error(`Tool ${name} not found`);
        }
        return await tool.execute(args);
    }
}
