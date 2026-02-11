import { AIProvider } from "../providers/AIProvider";
import { MARIE_YOLO_SYSTEM_PROMPT } from "../../../prompts";
import { ConfigService } from "../../config/ConfigService";
import { MarieResponse } from "../core/MarieResponse";
import { CouncilStrategy } from "../council/MarieCouncilTypes";

type YoloUrgency = 'LOW' | 'MEDIUM' | 'HIGH';

export interface MarieYOLODecision {
    strategy: CouncilStrategy;
    urgency: YoloUrgency;
    confidence: number;
    isContinueDirective: boolean;
    structuralUncertainty: boolean;
    reason: string;
    raw: string;
}

export class MarieYOLO {
    constructor(private provider: AIProvider) { }

    public async evaluate(
        messages: any[],
        councilContext: string,
        runContext?: {
            flowState?: number;
            successStreak?: number;
            totalErrors?: number;
            hotspotCount?: number;
        }
    ): Promise<MarieYOLODecision> {
        try {
            const contextPrompt = `\n\n[FOUNDER CONTEXT]\n${councilContext}\n\n[RUNTIME SNAPSHOT]\nFlow: ${runContext?.flowState ?? 'N/A'}\nStreak: ${runContext?.successStreak ?? 'N/A'}\nTotal Errors: ${runContext?.totalErrors ?? 'N/A'}\nHotspot Count: ${runContext?.hotspotCount ?? 'N/A'}\n\nReturn founder guidance in the exact structure below:\nStrategy: EXECUTE|DEBUG|RESEARCH|HYPE\nUrgency: LOW|MEDIUM|HIGH\nConfidence: 0.5-2.5\nStructural Uncertainty: YES|NO\nContinue Directive: YES|NO\nReason: <one concise line>`;

            const providerResponse = await this.provider.createMessage({
                model: ConfigService.getModel(),
                system: MARIE_YOLO_SYSTEM_PROMPT,
                messages: [
                    ...messages.map(m => ({ role: m.role, content: m.content })),
                    { role: 'user', content: contextPrompt }
                ],
                max_tokens: 900,
            });

            const raw = MarieResponse.wrap(providerResponse.content).getText().substring(0, 1200);
            return this.parseDecision(raw, messages);
        } catch (error) {
            console.error("MarieYOLO evaluation error", error);
            return {
                strategy: 'EXECUTE',
                urgency: 'MEDIUM',
                confidence: 1.0,
                isContinueDirective: this.hasContinueDirective(messages),
                structuralUncertainty: false,
                reason: 'Founder fallback: preserve forward momentum with safe confidence.',
                raw: 'Fallback decision (provider error)'
            };
        }
    }

    private parseDecision(raw: string, messages: any[]): MarieYOLODecision {
        const normalized = raw.replace(/\r/g, '');

        const strategyMatch = normalized.match(/Strategy\s*:\s*(EXECUTE|DEBUG|RESEARCH|HYPE|PANIC)/i);
        const urgencyMatch = normalized.match(/Urgency\s*:\s*(LOW|MEDIUM|HIGH)/i);
        const confidenceMatch = normalized.match(/Confidence\s*:\s*([0-9]+(?:\.[0-9]+)?)/i);
        const uncertaintyMatch = normalized.match(/Structural\s*Uncertainty\s*:\s*(YES|NO|TRUE|FALSE)/i);
        const continueMatch = normalized.match(/Continue\s*Directive\s*:\s*(YES|NO|TRUE|FALSE)/i);
        const reasonMatch = normalized.match(/Reason\s*:\s*(.+)/i);

        const inferredStrategy = this.inferStrategy(normalized);
        const strategy = (strategyMatch?.[1]?.toUpperCase() as CouncilStrategy) || inferredStrategy;
        const urgency = (urgencyMatch?.[1]?.toUpperCase() as YoloUrgency) || this.inferUrgency(normalized);
        const confidence = this.clampConfidence(Number(confidenceMatch?.[1] ?? this.inferConfidence(urgency, strategy)));
        const structuralUncertainty = this.parseBoolean(uncertaintyMatch?.[1]) || this.inferUncertainty(normalized);
        const isContinueDirective = this.parseBoolean(continueMatch?.[1]) || this.hasContinueDirective(messages) || /continue\s+immediately/i.test(normalized);

        return {
            strategy,
            urgency,
            confidence,
            structuralUncertainty,
            isContinueDirective,
            reason: (reasonMatch?.[1] || this.defaultReason(strategy, urgency)).trim().substring(0, 220),
            raw: normalized.substring(0, 1200)
        };
    }

    private inferStrategy(text: string): CouncilStrategy {
        if (/uncertainty|unknown|unclear|ambiguous\s+structure|dependency\s+risk/i.test(text)) return 'DEBUG';
        if (/research|investigate|inspect/i.test(text)) return 'RESEARCH';
        if (/ship|launch|demo day|hype|singularity/i.test(text)) return 'HYPE';
        return 'EXECUTE';
    }

    private inferUrgency(text: string): YoloUrgency {
        if (/immediately|now|urgent|critical momentum|no hesitation/i.test(text)) return 'HIGH';
        if (/careful|cautious|stability/i.test(text)) return 'LOW';
        return 'MEDIUM';
    }

    private inferConfidence(urgency: YoloUrgency, strategy: CouncilStrategy): number {
        if (strategy === 'HYPE') return 2.0;
        if (urgency === 'HIGH') return 1.9;
        if (urgency === 'LOW') return 1.0;
        return 1.5;
    }

    private inferUncertainty(text: string): boolean {
        return /structural\s+uncertainty|critical unknown|not enough context|missing wiring/i.test(text);
    }

    private defaultReason(strategy: CouncilStrategy, urgency: YoloUrgency): string {
        return `Founder signal: ${strategy} with ${urgency.toLowerCase()} urgency.`;
    }

    private parseBoolean(value?: string): boolean {
        if (!value) return false;
        return ['YES', 'TRUE'].includes(value.toUpperCase());
    }

    private clampConfidence(value: number): number {
        if (!Number.isFinite(value)) return 1.2;
        return Math.min(2.5, Math.max(0.5, value));
    }

    private hasContinueDirective(messages: any[]): boolean {
        const lastUser = [...messages].reverse().find(m => m?.role === 'user' && typeof m?.content === 'string');
        if (!lastUser) return false;
        return /\bcontinue\b/i.test(lastUser.content);
    }
}