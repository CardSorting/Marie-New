import { useState, useEffect, useRef } from 'react';
import type { MarieStatus, MessageType } from '../types';

export function useScroll(messages: MessageType[], marieStatus: MarieStatus) {
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const messagesListRef = useRef<HTMLDivElement>(null);
    const isAtBottomRef = useRef(true);
    const [showScrollButton, setShowScrollButton] = useState(false);
    const [hasUnreadMessages, setHasUnreadMessages] = useState(false);

    // IntersectionObserver for robust bottom tracking
    useEffect(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                isAtBottomRef.current = entry.isIntersecting;
                if (entry.isIntersecting) {
                    setHasUnreadMessages(false);
                    setShowScrollButton(false);
                }
            },
            { root: messagesListRef.current, threshold: 0.1 }
        );

        if (messagesEndRef.current) {
            observer.observe(messagesEndRef.current);
        }

        return () => {
            observer.disconnect();
        };
    }, []);

    const scrollToBottom = (smooth = true) => {
        if (!messagesEndRef.current) return;

        // Use requestAnimationFrame to ensure DOM is ready and reduce layout thrashing
        requestAnimationFrame(() => {
            messagesEndRef.current?.scrollIntoView({
                behavior: smooth ? 'smooth' : 'auto',
                block: 'end'
            });
            setHasUnreadMessages(false);
            isAtBottomRef.current = true;
        });
    };

    const handleScroll = () => {
        if (!messagesListRef.current) return;
        const { scrollTop, scrollHeight, clientHeight } = messagesListRef.current;

        // Fallback: manual check only if observer isn't enough for button visibility
        const isNearBottom = scrollHeight - scrollTop - clientHeight < 40;
        setShowScrollButton(!isNearBottom && !isAtBottomRef.current);
    };

    useEffect(() => {
        // Check if we should auto-scroll
        let shouldScroll = isAtBottomRef.current;

        // Magnetic Snap: If within 100px of bottom, force snap to bottom
        if (!shouldScroll && messagesListRef.current) {
            const { scrollTop, scrollHeight, clientHeight } = messagesListRef.current;
            if (scrollHeight - scrollTop - clientHeight < 100) {
                shouldScroll = true;
            }
        }

        if (shouldScroll) {
            // Instant scroll during streaming (responding) to prevent jitter
            // Smooth scroll only when the response is complete (idle)
            scrollToBottom(marieStatus === 'idle');
        } else {
            requestAnimationFrame(() => setHasUnreadMessages(true));
        }
    }, [messages, marieStatus]);

    return {
        messagesEndRef,
        messagesListRef,
        showScrollButton,
        hasUnreadMessages,
        scrollToBottom,
        handleScroll,
        setHasUnreadMessages, // expose if needed
        setShowScrollButton   // expose if needed
    };
}
