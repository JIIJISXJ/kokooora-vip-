const BASE_URL = "https://v3.football.api-sports.io";

const ALLOWED = new Set([
  "fixtures",
  "fixtures/events",
  "fixtures/statistics",
  "fixtures/lineups",
  "leagues",
  "standings",
  "teams",
  "players",
  "players/topscorers",
  "players/topassists",
  "players/squads",
  "teams/statistics"
]);

const ALLOWED_PARAMS = new Set([
  "date", "live", "league", "season", "fixture", "team", "country",
  "current", "search", "id", "last", "next", "from", "to", "timezone",
  "page", "type", "player", "venue"
]);

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const key = process.env.API_FOOTBALL_KEY;
  if (!key) {
    return res.status(500).json({
      error: "API_FOOTBALL_KEY is missing in Vercel"
    });
  }

  const endpoint = String(req.query.endpoint || "fixtures")
    .replace(/^\/+|\/+$/g, "");

  if (!ALLOWED.has(endpoint)) {
    return res.status(400).json({ error: "Unsupported endpoint" });
  }

  const params = new URLSearchParams();

  for (const [name, value] of Object.entries(req.query)) {
    if (
      name === "endpoint" ||
      value == null ||
      !ALLOWED_PARAMS.has(name)
    ) continue;

    if (Array.isArray(value)) {
      value.forEach(v => params.append(name, String(v)));
    } else {
      params.set(name, String(value));
    }
  }

  const cacheSeconds =
    endpoint === "fixtures" ? 20 :
    endpoint === "leagues" ? 3600 :
    endpoint === "standings" ? 300 : 60;

  res.setHeader(
    "Cache-Control",
    `s-maxage=${cacheSeconds}, stale-while-revalidate=120`
  );

  res.setHeader("Vary", "Accept-Encoding");

  try {
    const upstream = await fetch(
      `${BASE_URL}/${endpoint}?${params.toString()}`,
      {
        headers: { "x-apisports-key": key },
        signal: AbortSignal.timeout(12000)
      }
    );

    const data = await upstream.json();
    return res.status(upstream.status).json(data);

  } catch (error) {
    return res.status(502).json({
      error: "Football API connection failed"
    });
  }
}
