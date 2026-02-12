import React from 'react';
import { Message } from './Message';
import { WelcomeScreen } from './WelcomeScreen';
import type { MessageType, MarieStatus, StreamState } from '../types';

interface MessageListProps {
    messages: MessageType[];
    marieStatus: MarieStatus;
    stream: StreamState & {
        elapsedMs?: number;
        waitingForApproval?: boolean;
    };
    messagesListRef: React.RefObject<HTMLDivElement | null>;
    messagesEndRef: React.RefObject<HTMLDivElement | null>;
    handleScroll: (e: React.UIEvent<HTMLDivElement>) => void;
    hasUnreadMessages: boolean;
    scrollProgress?: number;
    onSendMessage: (text: string) => void;
    onNewSession: () => void;
}

export const MessageList = React.memo<MessageListProps>(function MessageList({
    messages,
    marieStatus,
    stream,
    messagesListRef,
    messagesEndRef,
    handleScroll,
    hasUnreadMessages,
    onSendMessage,
    onNewSession
}) {
    const safeMessages = Array.isArray(messages) ? messages : [];
    const lastMsg = safeMessages.length > 0 ? safeMessages[safeMessages.length - 1] : null;

    // Optimistic working state: if marieStatus is 'thinking', we are working even if stream hasn't started
    const isMarieWorking = (marieStatus !== 'idle' && stream.streamStage !== 'done') || marieStatus === 'thinking';

    const getActiveStream = (isLast: boolean, role: MessageType['role']) => {
        if (!(isLast && isMarieWorking && role === 'marie')) {
            return undefined;
        }

        return {
            stage: stream.streamStage,
            completionPercent: stream.completionPercent,
            activeFilePath: stream.activeFilePath,
            currentStepLabel: stream.currentStepLabel,
            reasoning: stream.reasoning,
            activeObjective: Array.isArray(stream.progressObjectives) ? stream.progressObjectives.find((o: { id: string }) => o.id === stream.activeObjectiveId)?.label : undefined,
            objectives: Array.isArray(stream.progressObjectives) ? stream.progressObjectives : [],
            elapsedMs: stream.elapsedMs,
            waitingForApproval: stream.waitingForApproval
        };
    };

    // Apply streaming class for instant scroll during active generation
    const isStreaming = marieStatus === 'thinking' || marieStatus === 'responding';

    return (
        <div
            className={`messages-list ${hasUnreadMessages ? 'has-unread-pulse' : ''} ${isStreaming ? 'streaming' : ''}`}
            ref={messagesListRef}
            onScroll={handleScroll}
        >
            {safeMessages.length === 0 ? (
                <WelcomeScreen onAction={onSendMessage} onNewSession={onNewSession} />
            ) : (
                <>
                    {safeMessages.map((msg, i) => {
                        const isLast = i === safeMessages.length - 1;
                        const prevMsg = i > 0 ? safeMessages[i - 1] : null;
                        const hideMetadata = !!(prevMsg && prevMsg.role === msg.role && prevMsg.variant !== 'tool-call' && msg.variant !== 'tool-call');
                        const activeStream = getActiveStream(isLast, msg.role);

                        return (
                            <Message
                                key={i}
                                role={msg.role}
                                text={msg.text}
                                timestamp={msg.timestamp}
                                variant={msg.variant}
                                toolName={msg.toolName}
                                toolInput={msg.toolInput}
                                diff={msg.diff}
                                hideMetadata={hideMetadata}
                                stream={activeStream}
                            />
                        );
                    })}

                    {/* Work-in-progress Ghost Message */}
                    {isMarieWorking && (!lastMsg || lastMsg.role !== 'marie' || (lastMsg.variant === 'tool-call' && stream.streamStage !== 'responding')) && (
                        <Message
                            role="marie"
                            variant="thinking"
                            stream={{
                                stage: stream.streamStage,
                                completionPercent: stream.completionPercent,
                                activeFilePath: stream.activeFilePath,
                                currentStepLabel: stream.currentStepLabel,
                                reasoning: stream.reasoning,
                                activeObjective: Array.isArray(stream.progressObjectives) ? stream.progressObjectives.find((o: { id: string }) => o.id === stream.activeObjectiveId)?.label : undefined,
                                objectives: Array.isArray(stream.progressObjectives) ? stream.progressObjectives : [],
                                elapsedMs: stream.elapsedMs,
                                waitingForApproval: stream.waitingForApproval
                            }}
                        />
                    )}

                    <div ref={messagesEndRef} />
                </>
            )}
        </div >
    );
}, (prevProps, nextProps) => {
    // Custom comparison function for React.memo
    // Only re-render if messages, stream state, or marieStatus actually changed
    return (
        prevProps.messages === nextProps.messages &&
        prevProps.marieStatus === nextProps.marieStatus &&
        prevProps.stream.streamStage === nextProps.stream.streamStage &&
        prevProps.stream.completionPercent === nextProps.stream.completionPercent &&
        prevProps.hasUnreadMessages === nextProps.hasUnreadMessages
    );
});
