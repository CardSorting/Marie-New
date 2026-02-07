# Marie-New Development Standards (KonMari)

> *Guidance, not gospel. Pause, reflect, and choose with intention. Continuous evolution over perfection.*

---

## 🎯 Core Philosophy

**Inspired by KonMari Method**: We approach code with mindfulness—honoring what served us, learning from it, and evolving with gratitude. Philosophy guides our thinking; clarity guides our code.

### Before Any Change - Three Questions:

1. **What purpose did this serve?** (Observe with curiosity)
2. **What has this taught us?** (Learn with gratitude)  
3. **What brings clarity now?** (Choose with intention)

---

## 📝 Naming Standards (Non-Negotiable)

### Files - MUST use snake_case:
```
✅ prompt_manager.ts
✅ response_formatters.ts
❌ PromptRegistry.ts (wrong case)
❌ loadMcpDocumentation.ts (camelCase)
```

**Use descriptive verbs**: `manager`, `builder`, `optimizer`, `organizer`, `validator`  
**Use clear nouns**: `prompt`, `variant`, `template`, `tool`, `response`

---

## 🔧 Type Safety & Quality (Required)

### Non-Negotiable Rules:

✅ **DO**:
- Use specific types (never `any` without explicit justification)
- Validate ALL inputs before database operations
- Write tests for public methods (target 80%+ coverage)
- Add JSDoc to all public APIs
- Create actionable error messages with fix guidance

❌ **DON'T**:
- Use `any` type casually
- Skip input validation
- Leave public APIs undocumented
- Write vague error messages

---

## 🙏 Mindset

**Before each session**, remember:

*"I honor the code before me. I learn from every pattern. 'Legacy' was once innovative. I refactor not as criticism, but evolution. I write for clarity. I release with gratitude. I document what we learned. Every commit cares for future developers."*
