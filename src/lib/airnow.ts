export type AirNowReading = {
  DateObserved: string;
  HourObserved: number;
  LocalTimeZone: string;
  ReportingArea: string;
  StateCode: string;
  Latitude: number;
  Longitude: number;
  ParameterName: string; // "O3", "PM2.5", "PM10", "CO", "NO2", "SO2"
  AQI: number;
  Category: { Number: number; Name: string };
};

export type AirSnapshot = {
  zipCode: string;
  reportingArea: string | null;
  stateCode: string | null;
  observedAt: string | null;
  topPollutant: string | null;
  topAqi: number | null;
  category: string | null;
  categoryNumber: number | null;
  readings: AirNowReading[];
};

const CATEGORY_FALLBACK = ["", "Good", "Moderate", "Unhealthy for Sensitive Groups", "Unhealthy", "Very Unhealthy", "Hazardous"];

export function summarize(readings: AirNowReading[], zipCode: string): AirSnapshot {
  if (!readings.length) {
    return {
      zipCode,
      reportingArea: null,
      stateCode: null,
      observedAt: null,
      topPollutant: null,
      topAqi: null,
      category: null,
      categoryNumber: null,
      readings: [],
    };
  }
  const sorted = [...readings].sort((a, b) => b.AQI - a.AQI);
  const top = sorted[0];
  return {
    zipCode,
    reportingArea: top.ReportingArea ?? null,
    stateCode: top.StateCode ?? null,
    observedAt: `${top.DateObserved?.trim()} ${String(top.HourObserved).padStart(2, "0")}:00 ${top.LocalTimeZone ?? ""}`.trim(),
    topPollutant: top.ParameterName,
    topAqi: top.AQI,
    category: top.Category?.Name ?? CATEGORY_FALLBACK[top.Category?.Number] ?? null,
    categoryNumber: top.Category?.Number ?? null,
    readings: sorted,
  };
}

export function aqiCategoryNumber(aqi: number | null | undefined): number {
  if (aqi == null) return 0;
  if (aqi <= 50) return 1;
  if (aqi <= 100) return 2;
  if (aqi <= 150) return 3;
  if (aqi <= 200) return 4;
  if (aqi <= 300) return 5;
  return 6;
}