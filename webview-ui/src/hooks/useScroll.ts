import { useState, useEffect, useRef, useCallback } from 'react';
import type { MarieStatus, MessageType } from '../types';

/**
 * Simplified scroll hook focused on smoothness and performance.
 * No visual progress indicators - just smooth message scrolling.
 */
export function useScroll(messages: MessageType[], marieStatus: MarieStatus) {
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const messagesListRef = useRef<HTMLDivElement>(null);
    const isAtBottomRef = useRef(true);
    const lastMessageCountRef = useRef(messages.length);
    const [showScrollButton, setShowScrollButton] = useState(false);
    const [hasUnreadMessages, setHasUnreadMessages] = useState(false);

    // IntersectionObserver for bottom tracking
    useEffect(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                isAtBottomRef.current = entry.isIntersecting;
                if (entry.isIntersecting) {
                    setHasUnreadMessages(false);
                    setShowScrollButton(false);
                }
            },
            { root: messagesListRef.current, threshold: 0.1, rootMargin: '0px 0px 50px 0px' }
        );

        if (messagesEndRef.current) {
            observer.observe(messagesEndRef.current);
        }

        return () => observer.disconnect();
    }, []);

    const scrollToBottom = useCallback((smooth = true) => {
        if (!messagesEndRef.current) return;

        requestAnimationFrame(() => {
            messagesEndRef.current?.scrollIntoView({
                behavior: smooth ? 'smooth' : 'auto',
                block: 'end'
            });
            setHasUnreadMessages(false);
            isAtBottomRef.current = true;
        });
    }, []);

    const handleScroll = useCallback(() => {
        if (!messagesListRef.current) return;
        const { scrollTop, scrollHeight, clientHeight } = messagesListRef.current;
        const distanceFromBottom = scrollHeight - scrollTop - clientHeight;

        // Show button when scrolled up (100px threshold)
        const isNearBottom = distanceFromBottom < 100;
        setShowScrollButton(!isNearBottom && !isAtBottomRef.current);
    }, []);

    // Auto-scroll on new messages
    useEffect(() => {
        const messageCountChanged = messages.length !== lastMessageCountRef.current;
        lastMessageCountRef.current = messages.length;

        let shouldScroll = isAtBottomRef.current;

        // Magnetic Snap: within 150px of bottom
        if (!shouldScroll && messagesListRef.current) {
            const { scrollTop, scrollHeight, clientHeight } = messagesListRef.current;
            if (scrollHeight - scrollTop - clientHeight < 150) {
                shouldScroll = true;
            }
        }

        if (shouldScroll) {
            // Instant during streaming, smooth after
            const useSmooth = marieStatus === 'idle' && !messageCountChanged;
            scrollToBottom(useSmooth);
        } else if (messageCountChanged) {
            setHasUnreadMessages(true);
        }
    }, [messages, marieStatus, scrollToBottom]);

    return {
        messagesEndRef,
        messagesListRef,
        showScrollButton,
        hasUnreadMessages,
        scrollToBottom,
        handleScroll,
        setHasUnreadMessages,
        setShowScrollButton
    };
}
