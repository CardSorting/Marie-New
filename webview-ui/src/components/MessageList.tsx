import React, { useMemo } from 'react';
import { Message } from './Message';
import { WelcomeScreen } from './WelcomeScreen';
import type { MessageType, MarieStatus } from '../types';

interface MessageListProps {
    messages: MessageType[];
    marieStatus: MarieStatus;
    stream: any;
    messagesListRef: React.RefObject<HTMLDivElement | null>;
    messagesEndRef: React.RefObject<HTMLDivElement | null>;
    handleScroll: (e: React.UIEvent<HTMLDivElement>) => void;
    hasUnreadMessages: boolean;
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
    // Determine if we should show a skeleton/ghost loader
    const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null;

    // Optimistic working state: if marieStatus is 'thinking', we are working even if stream hasn't started
    const isMarieWorking = (marieStatus !== 'idle' && stream.streamStage !== 'done') || marieStatus === 'thinking';

    return (
        <div
            className={`messages-list ${hasUnreadMessages ? 'has-unread-pulse' : ''}`}
            ref={messagesListRef}
            onScroll={handleScroll}
        >
            {messages.length === 0 ? (
                <WelcomeScreen onAction={onSendMessage} onNewSession={onNewSession} />
            ) : (
                <>
                    {messages.map((msg, i) => {
                        const isLast = i === messages.length - 1;
                        const prevMsg = i > 0 ? messages[i - 1] : null;
                        const hideMetadata = !!(prevMsg && prevMsg.role === msg.role && prevMsg.variant !== 'tool-call' && msg.variant !== 'tool-call');

                        // Memoize activeStream computation to avoid recalculating on every render
                        const activeStream = useMemo(() => {
                            if (!(isLast && isMarieWorking && msg.role === 'marie')) {
                                return undefined;
                            }
                            return {
                                stage: stream.streamStage,
                                completionPercent: stream.completionPercent,
                                activeFilePath: stream.activeFilePath,
                                currentStepLabel: stream.currentStepLabel,
                                reasoning: stream.reasoning,
                                activeObjective: stream.progressObjectives.find((o: any) => o.id === stream.activeObjectiveId)?.name,
                                objectives: stream.progressObjectives,
                                elapsedMs: stream.elapsedMs,
                                waitingForApproval: stream.waitingForApproval
                            };
                        }, [isLast, isMarieWorking, msg.role, stream]);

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
                                activeObjective: stream.progressObjectives.find((o: any) => o.id === stream.activeObjectiveId)?.name,
                                objectives: stream.progressObjectives,
                                elapsedMs: stream.elapsedMs,
                                waitingForApproval: stream.waitingForApproval
                            }}
                        />
                    )}

                    <div ref={messagesEndRef} />
                </>
            )}
        </div>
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
