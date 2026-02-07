export function ThinkingIndicator() {
    return (
        <div className="thinking-container">
            <div className="thinking-indicator-wrapper">
                <div className="thinking-indicator-glow"></div>
                <div className="thinking-indicator-inner">
                    <ThinkingDots />
                </div>
            </div>
            <span className="thinking-text">Marie is thinking...</span>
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
