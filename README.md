# AirVoice

An air quality chatbot that makes invisible danger visible. Enter a US zip code and AirVoice fetches live EPA AirNow readings, identifies the single biggest threat in the air right now, and replies — warm, direct, never alarmist — with streaming responses from Google Gemini.

Features:
- Live EPA AirNow data by zip code
- AQI "mood ring" background that shifts with air quality
- Animated breathing circle landing
- Health persona selector (Myself, My kids, Someone with asthma, My elderly parent)
- Streaming Gemini chat tailored to the selected persona

## Tech Stack

- TanStack Start (React 19, Vite 7, SSR on Cloudflare Workers)
- Tailwind CSS v4 + shadcn/ui
- Vercel AI SDK (streaming)
- Google Gemini via the Lovable AI Gateway
- EPA AirNow API

## Prerequisites

- [Bun](https://bun.sh) >= 1.1 (recommended) — or Node.js >= 20 with npm/pnpm
- Git
- An EPA AirNow API key — free, sign up at https://docs.airnowapi.org/account/request/
- A Lovable API key — auto-provisioned in your Lovable project. Grab it from **Project → Settings → Cloud → Secrets** (`LOVABLE_API_KEY`)

## Getting the code

Clone the repository:

```bash
git clone <your-repo-url> airvoice
cd airvoice
```

## Install dependencies

```bash
bun install
# or: npm install
# or: pnpm install
```

## Environment variables

Create a `.env` file in the project root:

```bash
# Required — get from Lovable project → Settings → Cloud → Secrets
LOVABLE_API_KEY=your_lovable_api_key_here

# Required — sign up at https://docs.airnowapi.org/account/request/
AIRNOW_API_KEY=your_airnow_api_key_here
```

> Both keys are read server-side only. Never commit `.env` — it is already in `.gitignore`.

## Run the dev server

```bash
bun run dev
# or: npm run dev
```

Open http://localhost:8080. The port is set by the Lovable Vite config; if it's taken, Vite will print the actual URL.

Try a US zip code like `90001` (Los Angeles), `30301` (Atlanta), or `10001` (NYC).

## Build for production

```bash
bun run build
bun run start
```

The build outputs a Cloudflare Workers–compatible bundle. You can deploy it to any platform that supports the TanStack Start Nitro output (Cloudflare Workers, Node, etc.). Make sure `LOVABLE_API_KEY` and `AIRNOW_API_KEY` are set in your hosting environment.

## Project structure

```text
src/
  routes/
    __root.tsx          # Root layout, head tags, mood-ring background
    index.tsx           # Landing + chat UI
    api/chat.ts         # Streaming Gemini endpoint (server route)
  lib/
    airnow.ts           # Types + summarize() helper
    airnow.functions.ts # Server function: fetch AirNow by zip
    ai-gateway.server.ts# Lovable AI Gateway provider
  styles.css            # Tailwind v4 theme + AQI palette
```

## Troubleshooting

- **"Missing LOVABLE_API_KEY"** — add it to `.env` and restart the dev server.
- **"AirNow API key is not configured"** — same, for `AIRNOW_API_KEY`.
- **"No monitoring stations within 25 miles"** — try a more urban zip code; rural areas may have no nearby sensor.
- **Port 8080 already in use** — stop the other process, or let Vite pick a new port.

## License

MIT