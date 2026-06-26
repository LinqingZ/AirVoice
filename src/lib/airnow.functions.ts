import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { summarize, type AirNowReading, type AirSnapshot } from "./airnow";

const ZipInput = z.object({ zipCode: z.string().regex(/^\d{5}$/, "Enter a 5-digit US zip code") });

export const fetchAirNow = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => ZipInput.parse(input))
  .handler(async ({ data }): Promise<{ snapshot: AirSnapshot } | { error: string }> => {
    const key = process.env.AIRNOW_API_KEY;
    if (!key) return { error: "AirNow API key is not configured on the server." };

    const url = new URL("https://www.airnowapi.org/aq/observation/zipCode/current/");
    url.searchParams.set("format", "application/json");
    url.searchParams.set("zipCode", data.zipCode);
    url.searchParams.set("distance", "25");
    url.searchParams.set("API_KEY", key);

    try {
      const res = await fetch(url.toString(), { headers: { Accept: "application/json" } });
      if (!res.ok) {
        return { error: `AirNow returned ${res.status}. Try a different zip code.` };
      }
      const json = (await res.json()) as AirNowReading[];
      if (!Array.isArray(json) || json.length === 0) {
        return { error: `No monitoring stations found within 25 miles of ${data.zipCode}.` };
      }
      return { snapshot: summarize(json, data.zipCode) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Failed to reach AirNow." };
    }
  });