---
name: gemini-lead-extractor
description: Structured AI lead qualification using @google/genai SDK with responseSchema, strict anti-hallucination rules, separate company extraction, and identity protection.
---

# Gemini Lead Extractor Skill

This skill governs all AI lead qualification, entity extraction, intent scoring, and conversation intelligence logic.

## 1. Native Structured Outputs
- Always use the official `@google/genai` SDK with `responseMimeType: "application/json"` and `responseSchema` (using `Type.OBJECT`, `Type.STRING`, `Type.BOOLEAN`, etc.).
- Never rely on brittle prompt-only JSON requests or unvalidated free-text parsing.
- Provide a resilient rule-based fallback (`runRuleBasedFallback`) when `GEMINI_API_KEY` is not present, ensuring the app functions completely in development.

## 2. Anti-Hallucination Directives
- **Zero-Guessing Rule:** If a user does NOT explicitly state their location, budget, or timeline, the extracted field must return `null`. Never default to `"Los Angeles"`, `"New York"`, or hypothetical budget numbers.
- **Name vs. Company Separation:** 
  - Phrases like `"Hi, I'm Chloe from Bennett Logistics"` must cleanly extract `customerName: "Chloe"` and `company: "Bennett Logistics"`.
  - Strip trailing prepositions (`"from"`, `"at"`, `"with"`) so names like `"Chloe from"` are strictly prevented.

## 3. Contact Identity Protection
- Do not overwrite an existing, verified contact name or manually edited name with generic simulator persona names or placeholder tokens on subsequent inbound messages.
- Only update `Contact.name` from AI extraction if `Contact.name` is missing or currently holds a temporary placeholder (e.g. `Lead (+1...)`).
