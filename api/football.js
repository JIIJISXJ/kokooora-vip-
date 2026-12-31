
// KOOOOORA VIP — Football API Proxy
// Add API_FOOTBALL_KEY in Vercel Environment Variables.

const BASE_URL = "https://v3.football.api-sports.io";

const ALLOWED_ENDPOINTS = new Set([
  "fixtures",
  "leagues",
  "standings",
  "teams",
  "players",
  "players/squads",
  "venues",
]);

export default async function handler(req, res) {
  res.setHeader(
    "Cache-Control",
    "s-maxage=30, stale-while-revalidate=60"
  );

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({
      error: "Method not allowed",
    });
  }

  const apiKey = process.env.API_FOOTBALL_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "API key is not configured",
    });
  }

  const endpoint = String(
    req.query.endpoint || "fixtures"
  ).replace(/^\/+|\/+$/g, "");

  if (!ALLOWED_ENDPOINTS.has(endpoint)) {
    return res.status(400).json({
      error: "Unsupported endpoint",
    });
  }

  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(req.query)) {
    if (key === "endpoint" || value == null) continue;

    if (Array.isArray(value)) {
      value.forEach(item =>
        params.append(key, String(item))
      );
    } else {
      params.set(key, String(value));
    }
  }

  try {
    const url = `${BASE_URL}/${endpoint}${
      params.size ? `?${params}` : ""
    }`;

    const response = await fetch(url, {
      headers: {
        "x-apisports-key": apiKey,
      },
    });

    const data = await response.json();

    return res.status(response.status).json(data);

  } catch (error) {
    return res.status(502).json({
      error: "Could not reach API-Football",
    });
  }
}
