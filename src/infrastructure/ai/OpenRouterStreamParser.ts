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
        let currentChunk = content;

        while (true) {
            const detection = this.tagDetector.process(currentChunk);
            currentChunk = ""; // Clear chunk so subsequent loops pull from detector buffer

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

            // --- Buffer Growth Safety ---
            if (this.llamaBuffer.length > 50000) { // 50k chars is a sane upper limit for a tool call
                console.error("[Marie] Tool buffer exceeded safety limit (50k chars). Resetting.");
                this.llamaBuffer = "";
                this.llamaToolMode = false;
                break;
            }

            // 2. Handle Tag Boundaries
            if (detection.type === 'tag') {
                const tag = detection.tag!;

                // --- Start of Tool Section ---
                if (tag === '<tool>' || tag === '<|tool_call_begin|>') {
                    this.llamaToolMode = true;
                    events.push({ type: "stage_change", stage: "calling_tool", label: "Using tool..." });
                    this.llamaBuffer += tag;
                }

                // --- End of Tool Section ---
                else if (tag === '</tool>' || tag === '<|tool_call_end|>') {
                    this.llamaBuffer += tag;

                    // Use robust extraction from JsonUtils
                    const extracted = JsonUtils.extractToolCall(this.llamaBuffer);

                    if (extracted) {
                        const id = extracted.id || `call_${Date.now()}_${this.indexCount}`;
                        console.log(`[Marie] Tool extracted: ${extracted.name} (ID: ${id})`);

                        events.push({
                            type: "tool_call_delta",
                            index: this.indexCount,
                            id: id,
                            name: extracted.name,
                            argumentsDelta: JSON.stringify(extracted.input)
                        });

                        this.toolCalls[this.indexCount] = {
                            id: id,
                            name: extracted.name,
                            arguments: JSON.stringify(extracted.input)
                        };

                        this.indexCount++;
                    } else {
                        console.warn("[Marie] Saw tool tags but failed to extract tool call. Buffer:", this.llamaBuffer.substring(0, 200));
                    }

                    // Reset llamaBuffer but keep llamaToolMode true if extraction failed
                    // (The provider will report an error based on llamaToolMode at the end)
                    this.llamaBuffer = "";
                    if (extracted) {
                        this.llamaToolMode = false;
                    }
                }

                // Continue loop to see if there are more tags in the detector buffer
                continue;
            }

            // If we didn't find a tag (type is 'content' or 'incomplete'), we are done with this chunk
            break;
        }

        return events;
    }

    public getCollectedToolCalls(): Record<number, { id: string; name: string; arguments: string }> {
        return this.toolCalls;
    }

    public getLlamaToolMode(): boolean {
        return this.llamaToolMode;
    }
}
