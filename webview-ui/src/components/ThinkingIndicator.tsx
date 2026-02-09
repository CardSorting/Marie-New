import { useState, useEffect } from 'react';

const thinkingLabels = [
    "Marie is thinking...",
    "Gathering context...",
    "Analyzing requirements...",
    "Drafting a thoughtful plan...",
    "Consulting inner magic...",
    "Exploring the garden...",
    "Mapping dependencies...",
    "Verifying structural health...",
    "Polishing ideas...",
    "Preparing to sprout...",
];

export function ThinkingIndicator() {
    const [labelIndex, setLabelIndex] = useState(0);

    useEffect(() => {
        const interval = setInterval(() => {
            setLabelIndex((prev) => (prev + 1) % thinkingLabels.length);
        }, 3000);
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="thinking-container">
            <div className="thinking-indicator-wrapper">
                <div className="thinking-indicator-glow"></div>
                {/* Heartbeat pulse effect */}
                <div className="thinking-brain-wave"></div>
                <div className="thinking-indicator-inner">
                    <ThinkingDots />
                </div>
            </div>
            <span className="thinking-text">{thinkingLabels[labelIndex]}</span>
        </div>
    );
}

function ThinkingDots() {
    return (
        <div className="thinking-dots">
            <div className="thinking-dot"></div>
            <div className="thinking-dot"></div>
            <div className="thinking-dot"></div>
        </div>
    );
}
