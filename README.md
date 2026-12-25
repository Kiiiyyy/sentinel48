# Sentinel48 — Autonomous 48-Hour Launch Guardian

Sentinel48 is an Agentic AI Revenue & Monetization Guardian for YouTube Creators during the critical 48-hour launch window. It provides a broadcast-style command center for monitoring early video performance, investigating monetization incidents, and keeping creator approval between recommendations and any consequential action.

## 1. Project Header

- **Project:** Sentinel48
- **Event:** Tech League 2026
- **Category:** Agentic AI / Creator Operations
- **Primary audience:** YouTube creators and their operations teams
- **Demo modes:** Zero-login Sandbox and Live YouTube workspace

## 2. Key Features

- Dashboard KPIs for 48-hour videos, active incidents, hourly revenue exposure, and resolved 24-hour protection.
- Sandbox simulator for Content ID, limited ads, and fast re-uploader scenarios.
- Gemini-powered investigation with deterministic, read-only evidence tools and durable agent traces.
- Human-in-the-loop approval, safe fallback, or hold decisions with an audit receipt.
- License Vault for license evidence and channel-specific records.
- Live YouTube Pre-Flight audit using YouTube Data API v3, with public oEmbed metadata fallback.
- Email-as-Webhook parser for turning YouTube alert email text into a reviewable incident.
- Live Studio handoff links and copy-ready metadata or takedown drafts. The app does not submit external disputes or takedowns automatically.
- Health endpoint at `/api/health` for deployment checks.

## 3. Tech Stack

- Next.js App Router, React, TypeScript, Tailwind CSS
- Prisma 6 and PostgreSQL (Neon-compatible)
- Vercel AI SDK with Google Gemini Flash
- Google APIs client for YouTube Data API v3
- Zod validation and lucide-react icons

## 4. System Prerequisites

- Node.js 20 or later and npm
- PostgreSQL database URL (local or hosted)
- Google AI API key for agent investigations
- Optional YouTube Data API v3 key for richer pre-flight metadata; oEmbed is used as fallback
- Git and a Vercel account for hosted deployment

## 5. Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string used by Prisma. |
| `GOOGLE_GENERATIVE_AI_API_KEY` | For investigations | Google AI Studio API key for Gemini. |
| `GEMINI_MODEL` | No | Gemini model identifier; defaults to `gemini-2.5-flash`. |
| `YOUTUBE_API_KEY` | No | YouTube Data API v3 key. Without it, public oEmbed metadata is attempted. |
| `AGENT_RATE_LIMIT_MAX_PER_HOUR` | No | Per-identifier investigation limit; defaults to `10`. |

## 6. Getting Started

1. Install dependencies: `npm install`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL` plus any optional API keys.
3. Generate Prisma Client: `npx prisma generate`.
4. Apply the existing Prisma schema to your database: `npx prisma db push`.
5. Start the app: `npm run dev`.
6. Open `http://localhost:3000`. The build script runs Prisma generation before `next build`.

For Vercel, import the repository, configure the environment variables in Project Settings, and deploy. The production build command is `prisma generate && next build`. Configure the Neon/PostgreSQL connection string for the production environment and verify `/api/health` after deployment. Do not commit `.env` or real credentials.

## 7. Usage Example

1. Open the Sandbox dashboard and use **Reset Sandbox** to seed the demonstration channel and evidence vault.
2. Trigger **Dolar Kuning**, select the incident, and run **Jalankan Agen Investigasi**.
3. Inspect the durable read-only trace and evidence, then choose **Approve & Execute**, **Safe Fallback**, or **Hold / Escalate**.
4. Open **LIVE YOUTUBE** to audit a public video URL/ID or paste a YouTube notification email into Email-as-Webhook Parser.
5. Review resulting incidents and use the creator-facing Studio link/copy-ready handoff. External submission remains a creator action.

## 8. Demo Credentials & Zero-Login Access

No account or OAuth login is required for the Tech League 2026 demonstration. The Sandbox reset action seeds its demo channel and sample licenses. Live mode supports public-video metadata lookup and manually pasted alert email content without signing into a YouTube account. Private channel analytics and authenticated YouTube actions are not represented as connected unless separately integrated and configured.

## 9. License (MIT) & AI Tooling Acknowledgments

This project is intended to be released under the MIT License. Add the standard MIT license text and copyright holder details before distributing a formal release.

AI-assisted development acknowledgments: Google Gemini via the Vercel AI SDK powers the read-only incident investigation flow. AI coding assistance was used during implementation. Human creators remain responsible for reviewing evidence and approving any generated recommendation or handoff.
