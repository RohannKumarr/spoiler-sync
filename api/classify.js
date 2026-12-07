// Vercel serverless function: POST /api/classify
// Calls Google Gemini. Your key stays on the server, never in the browser.
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const { delay, events, notifications } = req.body || {};
  if (!Array.isArray(events) || !Array.isArray(notifications) || notifications.length > 30)
    return res.status(400).json({ error: "Bad input" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: "Missing GEMINI_API_KEY" });
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  const prompt = `A fan watches a stream delayed by ${Number(delay) || 15} seconds. Pitch events (index: fact): ${events.map((e, i) => i + ": " + String(e).slice(0, 120)).join("; ")}.
For each incoming phone notification, decide if it reveals the outcome of one pitch event (even indirectly: win-probability changes, celebrations, slang) and so must be held. Unrelated notifications must NOT be held.
Return ONLY a JSON array in order: {"hold":boolean,"ev":event index or -1,"reason":"max 12 words, why it was held"}.
Notifications:
` + notifications.map((n, i) => `${i}: [${String(n.app).slice(0, 40)}] ${String(n.text).slice(0, 200)}`).join("\n");

  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" }
      })
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: (data.error && data.error.message) || ("Gemini HTTP " + r.status) });
    const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").replace(/```json|```/g, "").trim();
    return res.status(200).json({ result: JSON.parse(text) });
  } catch (e) {
    return res.status(502).json({ error: "AI call failed: " + e.message });
  }
}
