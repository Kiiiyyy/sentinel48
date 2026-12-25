# AGENTS.md — Sentinel48 Engineering & Design Contract

## 1. Project Context
Sentinel48 is an Agentic AI Launch Sentinel (SRE for YouTube creators during the Golden 48 Hours) built for Tech League 2026.
Stack: Next.js (App Router) + TypeScript + Tailwind CSS + Prisma 6 + Neon PostgreSQL + Vercel AI SDK (`ai`, `@ai-sdk/google`) + Zod + `googleapis`.

## 2. Hard Technical Constraints (DO NOT VIOLATE)
- **Prisma Version Lock:** Keep `prisma@6` and `@prisma/client@6`. NEVER upgrade to Prisma 7/8 or alter `prisma/schema.prisma` unless explicitly requested in the Work Order.
- **Database Client:** Always import `prisma` from `@/lib/db` (singleton). Never instantiate `new PrismaClient()` inside API routes or components.
- **HITL Security Boundary (CRITICAL):**
  - `READ tools` (`query_license_vault`, `inspect_video_transcript`, `check_claimant_registry`, `calculate_revenue_at_risk`) may run autonomously inside `/api/incidents/[id]/investigate`.
  - `WRITE tools` (`execute_dispute_submission`, `patch_video_metadata`, `issue_reupload_takedown`) MUST NEVER be exposed to the LLM during investigation. They may ONLY execute deterministically inside `/api/incidents/[id]/decide` after human approval (`APPROVE_FULL` or `SAFE_FALLBACK`).
- **Deterministic Math:** Revenue-at-Risk calculations MUST be computed in TypeScript code (`Math.round((viewsPerHour / 1000) * effectiveRpmIdr * impactFactor)`), never guessed by the LLM.
- **Rate Limiting:** `/api/incidents/[id]/investigate` must enforce `checkRateLimit` from `@/lib/ratelimit`.

## 3. Anti-AI-Slop UI & Styling Rules
- **Aesthetic Direction:** Broadcast Control Room / Editorial Studio (inspired by Linear + studio telemetry). Clean, high-craft, low visual noise.
- **Palette Tokens (define in `globals.css`):**
  - Canvas `#0C0C0E`, Surface `#141417`, Elevated `#1C1C21`, Hairline Border `#26262C`
  - Primary Text `#F4F4F5`, Muted Text `#9CA3AF`
  - Accent `#E11D48` (use sparingly for primary CTA / active 48h indicator)
  - Semantics: Green `#10B981`, Yellow `#F59E0B`, Red `#EF4444`
- **Typography:** `Space Grotesk` (headings), `Inter` (UI/body), `JetBrains Mono` with `tabular-nums` (currency, timestamps, license codes, agent trace logs).
- **Strict Bans:**
  - NO purple/blue neon gradients, NO heavy drop shadows, NO stacked `backdrop-blur`, NO nested cards-inside-cards.
  - NO emojis in UI labels/buttons (use `lucide-react` icons consistently).
  - NO dynamic Tailwind class interpolation (e.g. ``bg-${color}-500``). Always use static lookup maps or CSS variables.
  - NO placeholder-only form fields; every input requires a visible `<label htmlFor>`.
- **Responsiveness & States:**
  - Verify mobile (`360px`) and desktop (`1280px`) with zero horizontal overflow (`overflow-x-clip`) and `min-h-dvh` instead of `h-screen`.
  - Touch targets >= `44x44px`. Respect `prefers-reduced-motion`.
  - Every async view/action must handle Loading (stable skeleton), Empty, Error (with retry), and Success states + disable buttons while in-flight to prevent double clicks.

## 4. Verification Protocol Before Reporting Done
After completing any Work Order, ALWAYS run and report:
1. `npx tsc --noEmit`
2. `npm run build`
3. Summarize modified/created files concisely and flag any blockers without inventing workarounds that violate Section 2.


