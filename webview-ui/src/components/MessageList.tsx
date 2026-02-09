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
    // Show if:
    // 1. We are NOT idle (working)
    // 2. We are NOT done (finished)
    // 3. We are NOT error (handled elsewhere usually, but safe to hide)
    // 4. Ideally, we shouldn't show if we are actively streaming text (responding phase usually handles this via the message),
    //    BUT the requirement is to reduce "waiting time" perception.
    //    Usually "thinking", "planning", "calling_tool", "editing" are the "gaps".
    //    "responding" means text is appearing, so status might be redundant OR helpful context.
    //    Let's show it for all active states to be safe and consistent, or maybe hide during 'responding' if it feels cluttered.
    //    For now, let's keep it for all active non-idle states to show "Thinking...", "Editing...", etc.
    const showInlineStatus = marieStatus !== 'idle' && marieStatus !== 'error' && stream.streamStage !== 'done';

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
