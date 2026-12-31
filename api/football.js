
const API_BASE = "https://v3.football.api-sports.io";

const ALLOWED_ENDPOINTS = new Set([
  "fixtures",
  "fixtures/events",
  "fixtures/statistics",
  "fixtures/lineups",
  "fixtures/players",
  "leagues",
  "standings",
  "players",
  "players/topscorers",
  "players/topassists",
  "players/squads",
  "teams",
  "teams/statistics"
]);

const ALLOWED_PARAMS = new Set([
  "id", "ids", "live", "date", "league", "season",
  "team", "teams", "fixture", "fixtures", "player",
  "players", "timezone", "from", "to", "page",
  "search", "country", "code", "name", "current",
  "last", "venue", "type"
]);

const cache = new Map();
const MAX_CACHE_ITEMS = 250;

function getCacheDuration(endpoint, params) {
  const live = params.get("live");

  if (endpoint === "fixtures" && live && live !== "false") {
    return 12;
  }

  if (endpoint === "fixtures") return 30;

  if (
    endpoint === "fixtures/events" ||
    endpoint === "fixtures/statistics" ||
    endpoint === "fixtures/lineups" ||
    endpoint === "fixtures/players"
  ) return 25;

  if (
    endpoint === "standings" ||
    endpoint.startsWith("players/")
  ) return 300;

  if (endpoint === "leagues") return 1800;

  if (endpoint === "teams") return 600;

  if (endpoint === "teams/statistics") return 120;

  return 30;
}

function send(res, status, data, cacheSeconds = 0) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (cacheSeconds > 0) {
    res.setHeader(
      "Cache-Control",
      `public, s-maxage=${cacheSeconds}, stale-while-revalidate=10`
    );
  } else {
    res.setHeader("Cache-Control", "no-store");
  }

  return res.status(status).json(data);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed" });
  }

  const apiKey = process.env.API_FOOTBALL_KEY;

  if (!apiKey) {
    return send(res, 500, {
      error: "API key is not configured",
      message: "Add API_FOOTBALL_KEY in Vercel Environment Variables."
    });
  }

  const endpoint = String(req.query.endpoint || "").trim();

  if (!ALLOWED_ENDPOINTS.has(endpoint)) {
    return send(res, 400, {
      error: "Invalid or unsupported endpoint"
    });
  }

  const params = new URLSearchParams();

  for (const [key, rawValue] of Object.entries(req.query)) {
    if (key === "endpoint") continue;

    if (!ALLOWED_PARAMS.has(key)) {
      return send(res, 400, {
        error: `Unsupported parameter: ${key}`
      });
    }

    const value = Array.isArray(rawValue)
      ? rawValue[0]
      : rawValue;

    if (value === undefined || value === null) continue;

    const cleanValue = String(value).trim();

    if (!cleanValue || cleanValue.length > 150) {
      return send(res, 400, {
        error: `Invalid value for parameter: ${key}`
      });
    }

    params.set(key, cleanValue);
  }

  const queryString = params.toString();
  const requestUrl = `${API_BASE}/${endpoint}${queryString ? `?${queryString}` : ""}`;

  const cacheSeconds = getCacheDuration(endpoint, params);
  const cacheKey = requestUrl;
  const now = Date.now();

  const cached = cache.get(cacheKey);

  if (cached && cached.expiresAt > now) {
    return send(res, 200, cached.data, cacheSeconds);
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    let response;

    try {
      response = await fetch(requestUrl, {
        method: "GET",
        headers: {
          "x-apisports-key": apiKey
        },
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      return send(res, response.status, {
        error: "Football API request failed",
        details: data?.errors || data?.message || "Unknown API error"
      });
    }

    if (data?.errors && Object.keys(data.errors).length > 0) {
      return send(res, 502, {
        error: "Football API returned an error",
        details: data.errors
      });
    }

    if (cache.size >= MAX_CACHE_ITEMS) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }

    cache.set(cacheKey, {
      data,
      expiresAt: now + cacheSeconds * 1000
    });

    return send(res, 200, data, cacheSeconds);

  } catch (error) {
    const isTimeout = error?.name === "AbortError";

    return send(res, isTimeout ? 504 : 502, {
      error: isTimeout
        ? "Football API request timed out"
        : "Unable to connect to Football API"
    });
  }
}
