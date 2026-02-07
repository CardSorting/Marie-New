# System Architecture: Marie-New 🏗️

Marie-New is designed with a strict emphasis on structural clarity and emotional alignment. The core architectural pattern is **Joy Zoning**.

## 🏗️ Joy Zoning Protocol

The system is partitioned into three distinct zones, each with its own purpose, constraints, and "vibe."

### 1. Joyful (Domain) ✨
- **Location**: `src/domain/`
- **Purpose**: High-level application intent, project philosophy, and human-centric logic.
- **Rules**: Must not know about the environment (VS Code) or specific AI providers. It works on abstract concepts.
- **Key Components**: `JoyTools.ts` (Logic for restructuring, health checks, and dashboard generation).

### 2. Infrastructure 🏗️
- **Location**: `src/infrastructure/`
- **Purpose**: Coordination and stability. It bridges the gap between mechanical execution and high-level intent.
- **Key Components**:
  - `ai/`: Providers for Anthropic and OpenRouter.
  - `config/`: Management of VS Code settings and secrets.
  - `tools/`: Registry and argument handling for Marie's autonomous capabilities.

### 3. Plumbing 🔧
- **Location**: `src/plumbing/`
- **Purpose**: Mechanical execution. Pure utility, boring but necessary.
- **Rules**: Minimal surface area. No knowledge of the system's "mission."
- **Key Components**:
  - `filesystem/`: File system wrappers.
  - `system/`: Terminal and command execution.
  - `analysis/`: Primitives for code parsing and health scoring.

---

## 📐 The Downward Flow Law
Dependencies must strictly flow in one direction: **Joyful -> Infrastructure -> Plumbing**.

| From \ To | Joyful | Infrastructure | Plumbing |
| :--- | :---: | :---: | :---: |
| **Joyful** | ✅ | ✅ | ❌ |
| **Infrastructure** | ❌ | ✅ | ✅ |
| **Plumbing** | ❌ | ❌ | ✅ |

*Violation of this law is considered "Conceptual Backflow" and is flagged by the `check_code_health` tool.*

---

## 🧠 Brain & Voice Pattern
The UI follows a strict delegation pattern:
- **App.tsx (The Brain)**: Owns state (`marieStatus`, `messages`). Orchestrates flow.
- **Message.tsx (The Voice)**: Owns visual representation. Purely presentational.

---
*Verified and Documented with Love. ✨*
