import * as vscode from 'vscode';
import Anthropic from '@anthropic-ai/sdk';
import { ConfigService } from '../config/ConfigService';
import { SUMMARIZATION_SYSTEM_PROMPT, SUMMARIZATION_USER_PROMPT } from '../../prompts';
import { AIProvider } from './AIProvider';
import { getErrorMessage } from '../../plumbing/utils/ErrorUtils';

export class ContextManager {
    private static estimateTokens(text: string): number {
        const tokensPerChar = ConfigService.getTokensPerChar();
        return Math.ceil(text.length * tokensPerChar);
    }

    private static getMessageTokens(message: Anthropic.MessageParam): number {
        if (typeof message.content === 'string') {
            return this.estimateTokens(message.content);
        } else if (Array.isArray(message.content)) {
            return message.content.reduce((acc, block) => {
                if (block.type === 'text') {
                    return acc + this.estimateTokens(block.text);
                }
                if (block.type === 'tool_use') {
                    return acc + this.estimateTokens(JSON.stringify(block.input));
                }
                if (block.type === 'tool_result') {
                    const content = typeof block.content === 'string' ? block.content : JSON.stringify(block.content);
                    return acc + this.estimateTokens(content || "");
                }
                return acc;
            }, 0);
        }
        return 0;
    }

    private static getTotalTokens(messages: Anthropic.MessageParam[]): number {
        return messages.reduce((acc, msg) => acc + this.getMessageTokens(msg), 0);
    }

    static async manage(
        messages: Anthropic.MessageParam[],
        provider: AIProvider
    ): Promise<Anthropic.MessageParam[]> {
        const maxTokens = ConfigService.getMaxContextTokens();
        const currentTokens = this.getTotalTokens(messages);

        if (currentTokens < maxTokens) {
            return messages;
        }

        vscode.window.showInformationMessage(`Marie is tidying up conversation history (${currentTokens} tokens)...`);

        const keepRecent = ConfigService.getKeepRecentMessages();

        if (messages.length <= keepRecent) {
            return messages;
        }

        const olderMessages = messages.slice(0, messages.length - keepRecent);
        const recentMessages = messages.slice(messages.length - keepRecent);

        try {
            const summaryResponse = await provider.createMessage({
                model: ConfigService.getModel(),
                max_tokens: 1024,
                messages: [
                    ...olderMessages,
                    {
                        role: "user",
                        content: SUMMARIZATION_USER_PROMPT
                    }
                ],
                system: SUMMARIZATION_SYSTEM_PROMPT
            });

            const summaryText = summaryResponse.content || "Summary unavailable.";

            const newHistory: Anthropic.MessageParam[] = [
                {
                    role: "user",
                    content: `[System Note: Previous conversation summary]\n${summaryText}`
                },
                ...recentMessages
            ];

            vscode.window.showInformationMessage(`Marie finished tidying. Tokens reduced from ${currentTokens} to ${this.getTotalTokens(newHistory)}.`);
            return newHistory;

        } catch (error: unknown) {
            const message = getErrorMessage(error);
            console.error("Context summarization failed:", message);
            vscode.window.showErrorMessage(`Failed to summarize conversation: ${message}. Continuing with full history.`);
            return messages;
        }
    }
}
