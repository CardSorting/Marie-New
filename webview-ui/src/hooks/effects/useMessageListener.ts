/**
 * Message event listener hook.
 *
 * This hook manages the message event listener lifecycle,
 * routing incoming messages to the appropriate handlers.
 */

import { useEffect, useRef } from 'react';
import type { HandlerRegistry, HandlerContext } from '../messageHandlers';

/**
 * Props for useMessageListener hook.
 */
export interface MessageListenerProps {
    /** Handler registry mapping message types to handlers */
    readonly registry: HandlerRegistry;
    /** Handler context passed to all handlers */
    readonly context: HandlerContext;
}

/**
 * Hook for setting up the message event listener.
 *
 * Attaches a message event listener on mount and cleans up on unmount.
 * Routes messages to handlers based on message type.
 *
 * @param props - Listener configuration
 */
export function useMessageListener({ registry, context }: MessageListenerProps): void {
    // Use a ref to always have access to the latest registry
    const registryRef = useRef<HandlerRegistry>(registry);

    // Update ref when registry changes
    useEffect(() => {
        registryRef.current = registry;
    }, [registry]);

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const message = event.data;
            const messageType = message?.type as string;

            if (!messageType) return;

            // Look up the handler in the registry
            const handler = registryRef.current[messageType];

            if (handler) {
                handler(message, context);
            } else {
                // Unknown message type - could log for debugging
                // console.warn(`Unknown message type received: ${messageType}`);
            }
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, [context]);
}
