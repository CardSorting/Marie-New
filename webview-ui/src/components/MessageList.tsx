import React from 'react';
import { Message } from './Message';
import { WelcomeScreen } from './WelcomeScreen';
import { StreamStatus } from './StreamStatus';
import type { MessageType, MarieStatus } from '../types';

interface MessageListProps {
    messages: MessageType[];
    marieStatus: MarieStatus;
    stream: any; // We'll type this looser for now to match useMarie hook output, or strictly if available
    messagesListRef: React.RefObject<HTMLDivElement | null>;
    messagesEndRef: React.RefObject<HTMLDivElement | null>;
    handleScroll: (e: React.UIEvent<HTMLDivElement>) => void;
    hasUnreadMessages: boolean;
    onSendMessage: (text: string) => void;
    onNewSession: () => void;
}

const SkeletonMessage = () => (
    <div className="message-row marie">
        <div className="avatar-ghost" />
        <div className="message-content">
            <div className="skeleton-message">
                <div className="skeleton-line medium" />
                <div className="skeleton-line long" />
                <div className="skeleton-line short" />
            </div>
        </div>
    </div>
);

export const MessageList: React.FC<MessageListProps> = ({
    messages,
    marieStatus,
    stream,
    messagesListRef,
    messagesEndRef,
    handleScroll,
    hasUnreadMessages,
    onSendMessage,
    onNewSession
}) => {
    // Determine if we should show the inline status
    const showInlineStatus = marieStatus !== 'idle' && marieStatus !== 'error' && stream.streamStage !== 'done';

    // Determine if we should show a skeleton loader
    // Show if we are working but no Marie message is actively being typed yet
    // (e.g., during 'planning', 'thinking', or 'reviewing' if it's the start of a response)
    const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null;
    const isWaitingForResponse = marieStatus !== 'idle' && (!lastMsg || lastMsg.role !== 'marie' || (lastMsg.variant === 'tool-call' && stream.streamStage !== 'responding'));
    const showSkeleton = isWaitingForResponse && stream.streamStage !== 'thinking'; // Thinking already has ThinkingIndicator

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
                        const prevMsg = i > 0 ? messages[i - 1] : null;
                        const hideMetadata = !!(prevMsg && prevMsg.role === msg.role && prevMsg.variant !== 'tool-call' && msg.variant !== 'tool-call');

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
                            />
                        );
                    })}

                    {/* Skeleton Loader during planning/executing gaps */}
                    {showSkeleton && <SkeletonMessage />}

                    {/* Inline Status Feedback */}
                    {showInlineStatus && (
                        <div className="message-row marie">
                            <div className="message-content-wrapper" style={{ width: '100%', paddingLeft: 0 }}>
                                <div className="inline-feedback-container" style={{
                                    opacity: 0.9,
                                    transform: 'scale(0.98)',
                                    transformOrigin: 'left center',
                                    animation: 'pulse-subtle 2s infinite ease-in-out'
                                }}>
                                    <StreamStatus
                                        stage={stream.streamStage}
                                        startedAt={stream.streamStartedAt}
                                        stepCount={stream.stepCount}
                                        toolCount={stream.toolCount}
                                        currentStep={stream.currentStepLabel}
                                        usage={stream.tokenUsage}
                                        completionPercent={stream.completionPercent}
                                        lifecycleStage={stream.lifecycleStage}
                                        ritualComplete={stream.ritualComplete}
                                        activeFilePath={stream.activeFilePath}
                                        currentPass={stream.currentPass}
                                        totalPasses={stream.totalPasses}
                                        passFocus={stream.passFocus}
                                        compact={true}
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    <div ref={messagesEndRef} />
                </>
            )}
        </div>
    );
};
