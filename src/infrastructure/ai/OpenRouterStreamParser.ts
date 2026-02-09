import { AIStreamEvent } from "./AIProvider";
import { StreamTagDetector } from "../../plumbing/utils/StreamTagDetector";
import { JsonUtils } from "../../plumbing/utils/JsonUtils";
import { getErrorMessage } from "../../plumbing/utils/ErrorUtils";

export class OpenRouterStreamParser {
    private tagDetector: StreamTagDetector;
    private llamaToolMode: boolean = false;
    private llamaBuffer: string = "";
    private toolCalls: Record<number, { id: string; name: string; arguments: string }> = {};
    private indexCount: number = 0;
    private hasStartedContent: boolean = false;

    constructor() {
        this.tagDetector = new StreamTagDetector();
    }

    /**
     * Processes a content delta from the OpenRouter stream.
     * Returns an array of events to be emitted.
     */
    public processContent(content: string): AIStreamEvent[] {
        const events: AIStreamEvent[] = [];
        const detection = this.tagDetector.process(content);

        // 1. Handle safe text (content or incomplete tag prefix)
        if (detection.text) {
            if (this.llamaToolMode) {
                this.llamaBuffer += detection.text;
            } else {
                if (!this.hasStartedContent) {
                    this.hasStartedContent = true;
                    events.push({ type: "stage_change", stage: "responding", label: "Generating response..." });
                }
                events.push({ type: "content_delta", text: detection.text });
            }
        }

        // 2. Handle Tag Boundaries
        if (detection.type === 'tag') {
            const tag = detection.tag!;

            // --- Start of Tool Section ---
            if (tag === '<tool>' || tag === '<|tool_call_begin|>') {
                this.llamaToolMode = true;
                events.push({ type: "stage_change", stage: "calling_tool", label: "Using tool..." });
                // We append the tag to buffer so that standard extractors (if used later) can see it,
                // or just to maintain context for Llama 3 regex which expects the tags.
                this.llamaBuffer += tag;
            }

            // --- End of Tool Section ---
            else if (tag === '</tool>' || tag === '<|tool_call_end|>') {
                this.llamaBuffer += tag;

                // Attempt Extraction (Llama 3 Style)
                // We use a regex that matches the specific Llama 3 format
                const llamaRegex = /<\|tool_call_begin\|>\s*([\w\.]+)(?::\d+)?\s*<\|tool_call_argument_begin\|>\s*({[\s\S]*?})\s*<\|tool_call_end\|>/g;
                let match;
                let foundTool = false;

                while ((match = llamaRegex.exec(this.llamaBuffer)) !== null) {
                    foundTool = true;
                    const name = match[1].replace(/^functions\./, '');
                    let args = {};
                    try {
                        args = JSON.parse(JsonUtils.repairJson(match[2]));
                    } catch (e) {
                        console.error("Failed to parse Llama args:", e);
                    }

                    const id = `call_${Date.now()}_${this.indexCount}`;

                    events.push({
                        type: "tool_call_delta",
                        index: this.indexCount,
                        id: id,
                        name: name,
                        argumentsDelta: JSON.stringify(args)
                    });

                    // Store for final reconstruction if needed (though we emit full args here)
                    this.toolCalls[this.indexCount] = {
                        id: id,
                        name: name,
                        arguments: JSON.stringify(args)
                    };

                    this.indexCount++;
                }

                // Fallback for strict <tool> tags which might just contain JSON
                if (!foundTool && tag === '</tool>') {
                    // Try extracting generic JSON from the buffer
                    const possibleJson = this.llamaBuffer.replace(/<\/?tool>/g, '').trim();
                    if (possibleJson) {
                        try {
                            const parsed = JSON.parse(JsonUtils.repairJson(possibleJson));
                            const name = parsed.tool_name || parsed.name || "unknown_tool";
                            const id = `call_${Date.now()}_${this.indexCount}`;

                            events.push({
                                type: "tool_call_delta",
                                index: this.indexCount,
                                id: id,
                                name: name,
                                argumentsDelta: JSON.stringify(parsed)
                            });

                            this.toolCalls[this.indexCount] = {
                                id: id,
                                name: name,
                                arguments: JSON.stringify(parsed)
                            };
                            this.indexCount++;
                        } catch (e) {
                            // Ignore non-json content in tags
                        }
                    }
                }

                // Reset
                this.llamaBuffer = "";
                this.llamaToolMode = false;
            }
        }

        return events;
    }

    public getCollectedToolCalls(): Record<number, { id: string; name: string; arguments: string }> {
        return this.toolCalls;
    }
}
