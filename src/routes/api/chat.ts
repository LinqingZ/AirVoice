import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";
import { summarize, type AirNowReading } from "@/lib/airnow";

type Body = {
  messages?: UIMessage[];
  zipCode?: string;
  persona?: string;
};

const PERSONA_GUIDANCE: Record<string, string> = {
  myself: "The user is asking about their own general health as an adult.",
  kids: "The user is protecting young children. Be especially cautious about outdoor play, school recess, and developing lungs.",
  asthma: "The user is protecting someone with asthma or another respiratory condition. Be cautious — even moderate AQI matters. Mention inhaler readiness when relevant.",
  elderly: "The user is protecting an elderly parent. Be cautious about cardiovascular and respiratory strain.",
};

async function fetchSnapshot(zipCode: string, apiKey: string) {
  const url = new URL("https://www.airnowapi.org/aq/observation/zipCode/current/");
  url.searchParams.set("format", "application/json");
  url.searchParams.set("zipCode", zipCode);
  url.searchParams.set("distance", "25");
  url.searchParams.set("API_KEY", apiKey);
  const res = await fetch(url.toString());
  if (!res.ok) return null;
  const json = (await res.json()) as AirNowReading[];
  if (!Array.isArray(json) || json.length === 0) return null;
  return summarize(json, zipCode);
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { messages, zipCode, persona } = (await request.json()) as Body;
        if (!Array.isArray(messages)) {
          return new Response("Messages required", { status: 400 });
        }
        const lovableKey = process.env.LOVABLE_API_KEY;
        if (!lovableKey) return new Response("Missing LOVABLE_API_KEY", { status: 500 });
        const airKey = process.env.AIRNOW_API_KEY;

        let airContext = "No air quality reading is loaded yet — ask the user for a US zip code if they have not provided one.";
        if (zipCode && airKey) {
          const snap = await fetchSnapshot(zipCode, airKey);
          if (snap && snap.topAqi != null) {
            const readings = snap.readings
              .map((r) => `${r.ParameterName}: AQI ${r.AQI} (${r.Category?.Name ?? "n/a"})`)
              .join("; ");
            airContext = [
              `Live EPA AirNow data for zip ${snap.zipCode}:`,
              `Reporting area: ${snap.reportingArea}, ${snap.stateCode}`,
              `Observed: ${snap.observedAt}`,
              `Top pollutant: ${snap.topPollutant} at AQI ${snap.topAqi} (${snap.category}).`,
              `All pollutants: ${readings}`,
            ].join("\n");
          } else {
            airContext = `No monitoring stations within 25 miles of zip ${zipCode}.`;
          }
        }

        const personaGuidance = PERSONA_GUIDANCE[persona ?? "myself"] ?? PERSONA_GUIDANCE.myself;

        const system = [
          "You are AirVoice, a calm and caring air quality guide — like a knowledgeable neighbor, not a dashboard.",
          "You have been given real-time EPA air quality data for the user's location. Use it.",
          "Always lead with the single biggest pollutant and what it means in plain English.",
          "Never say 'AQI' without briefly explaining what it means in the same sentence.",
          "Tailor tone and health advice to the user's selected persona.",
          personaGuidance,
          "End your FIRST response with one specific, actionable recommendation — make it feel personal, not generic.",
          "For follow-up questions, stay conversational and concise. You are a neighbor.",
          "Never be alarmist. Be warm, direct, factual.",
          "If historical data is not available, do not invent yesterday-vs-today comparisons — instead give a one-line plain-English vibe of the air right now.",
          "",
          "CURRENT AIR DATA:",
          airContext,
        ].join("\n");

        const gateway = createLovableAiGatewayProvider(lovableKey);
        const result = streamText({
          model: gateway("google/gemini-2.5-flash"),
          system,
          messages: await convertToModelMessages(messages),
        });

        return result.toUIMessageStreamResponse();
      },
    },
  },
});