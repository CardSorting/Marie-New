# Marie-New 🧹✨

> "The question of what you want to own is actually the question of how you want to live your life." — Marie Kondo

**Marie-New** is a mindful AI coding partner for VS Code. She helps you write clean, intentional code, manage your project's clutter, and ensures every line sparks joy.

[Read our Living Project Protocol](docs/LIVING_PROJECT.md) 🌿

## Documentation 📚

*   **[The Living Project Protocol](docs/LIVING_PROJECT.md)**: Our philosophy on code as a living entity, lifecycle (Sprout, Bloom, Compost), and maintaining joy.
*   **[KonMari Standards](docs/konmari-standards.md)**: Technical guidelines for naming, typing, and code quality.
*   **[Joy Zoning Protocol](JOY_ZONING.md)**: Our philosophy on containing non-joyful code.

## Features

### 🧠 Mindful AI Assistant
Marie isn't just a chatbot. She embodies the **KonMari** philosophy:
- **Intentionality**: She asks "Why?" before "How?".
- **Clarity**: She enforces `snake_case` for files and strict type safety.
- **Gratitude**: She refactors with compassion, not criticism.

### 🛠️ Powerful Tools
Marie can autonomously:
- **Read & Write Files**: Create and modify code directly.
- **Execute Commands**: Run tests, builds, and system checks.
- **Search & Replace**: Find patterns and make precise edits.
- **Check Code Health**: Analyze files for complexity and "clutter" (TODOs, `any` types) with `check_code_health`.

### 🛡️ Safety First
- **Human-in-the-Loop**: Marie asks for your permission before any destructive action (writing files, running commands).
- **Tidy Protocol**: Automatically manages conversation history to prevent context overflow.

## Configuration

Marie creates a smooth experience with simple settings:

- `marie.apiKey`: Your Anthropic API Key.
- `marie.requireApproval`: Toggle permission checks (default: `true`).
- `marie.maxContextTokens`: Set the memory limit for the "Tidy Protocol".

## Getting Started

1.  **Install**: (Coming soon to Marketplace)
2.  **Set API Key**: Go to Settings (`Cmd+,`) -> `Marie` -> `Api Key`.
3.  **Chat**: Open the Marie sidebar and say "Hello!".
4.  **Spark Joy**: Ask Marie to "Check the health of this file" to see her magic in action.

## Philosophy

We believe code is a living thing. By treating it with respect and keeping it tidy, we create software that is a joy to maintain and use.

## Code Structure & Philosophy

Our codebase follows the **KonMari Method**:

1.  **`App.tsx` (The Brain)**: Pure orchestration. It knows *what* is happening (e.g., `marieStatus` state) but delegates *how* it looks.
2.  **`Message.tsx` (The Voice)**: Visual authority. It owns the representation of messages and the "thinking" state (`variant="thinking"`).
3.  **`constants.ts` (The Rules)**: Declarative configuration for quick actions and other static data.
4.  **`global.d.ts` (The Boundaries)**: Strict type definitions for external environments (VS Code API).

Everything has a home. Neutral items (like CSS) wait their turn. Expressive items (like Logic) are cherished and organized.

---

*Verified and Built with Love.* ✨
