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
                    // Check if this looks like a JSON block start even if not in llamaToolMode
                    // (Some models emit JSON directly without tags)
                    if (!this.hasStartedContent && detection.text.trim()) {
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

                // --- 2a. Thought Transitions ---
                if (tag === '<thought>') {
                    events.push({ type: "stage_change", stage: "thinking", label: "Thinking..." });
                    continue; // Thought content is stripped in Content Phase (detection.text)
                } else if (tag === '</thought>') {
                    events.push({ type: "stage_change", stage: "responding", label: "Generating response..." });
                    continue;
                }

                // --- 2b. Tool Transitions ---
                const isStartTag = tag === '<tool>' || tag === '<|tool_call_begin|>' || tag === '<function_calls>' || tag === '<invoke' || tag === '<tool_code>' || tag === '<tool_call>' || /^[\w_]+(?::\d+)?>$/.test(tag);
                const isEndTag = tag === '</tool>' || tag === '<|tool_call_end|>' || tag === '</invoke>' || tag === '</function_calls>' || tag === '</tool_code>' || tag === '</tool_call>';

                if (isStartTag) {
                    this.llamaToolMode = true;
                    events.push({ type: "stage_change", stage: "calling_tool", label: "Using tool..." });
                    this.llamaBuffer += tag;
                } else if (isEndTag) {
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
                        this.llamaToolMode = false; // Successfully extracted
                    } else {
                        console.warn("[Marie] Saw tool tags but failed to extract tool call. Buffer:", this.llamaBuffer.substring(0, 200));
                        // Stay in llamaToolMode to catch next end tag if this was just a nested tag or malformed
                    }

                    this.llamaBuffer = "";
                } else if (this.llamaToolMode) {
                    // Preservation: If we are in tool mode, ANY detected tag that isn't a transition
                    // must be preserved in the buffer (e.g. <parameter>)
                    this.llamaBuffer += tag;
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

    /**
     * Finalizes the stream and returns any last-minute tool calls that were in progress.
     * Useful for truncated responses.
     */
    public finalize(fullContent: string): AIStreamEvent[] {
        const events: AIStreamEvent[] = [];

        // 1. Attempt extraction from buffer if we were in tool mode or buffer has content
        let extracted = (this.llamaToolMode || this.llamaBuffer.trim())
            ? JsonUtils.extractToolCall(this.llamaBuffer)
            : null;

        // 2. If buffer fails or wasn't applicable, attempt extraction from full content as a last resort
        // This catches models that output raw JSON without any tags at all.
        if (!extracted) {
            extracted = JsonUtils.extractToolCall(fullContent);
        }

        if (extracted) {
            const id = extracted.id || `call_${Date.now()}_${this.indexCount}_final`;
            // Avoid duplicate events if this tool was already emitted during the stream
            const alreadyCollected = Object.values(this.toolCalls).some(tc =>
                tc.name === extracted!.name &&
                (tc.arguments === JSON.stringify(extracted!.input) || tc.arguments.includes(JSON.stringify(extracted!.input)))
            );

            if (!alreadyCollected) {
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
            }
            this.llamaToolMode = false;
            this.llamaBuffer = "";
        }
        return events;
    }
}
