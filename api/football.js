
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
  "players/topsassists",
  "players/squads",
  "teams/statistics"
]);

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=60");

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
    if (name === "endpoint" || value == null) continue;

    if (Array.isArray(value)) {
      value.forEach(v => params.append(name, String(v)));
    } else {
      params.set(name, String(value));
    }
  }

  try {
    const response = await fetch(
      `${BASE_URL}/${endpoint}?${params.toString()}`,
      {
        headers: {
          "x-apisports-key": key
        }
      }
    );

    const data = await response.json();

    return res.status(response.status).json(data);
  } catch (error) {
    return res.status(502).json({
      error: "Football API connection failed"
    });
  }
}
