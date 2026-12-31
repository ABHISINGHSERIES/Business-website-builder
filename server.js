import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import archiver from "archiver";
import { PassThrough } from "node:stream";
import dotenv from "dotenv";
dotenv.config();

const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "2mb" }));
app.use("/api/", rateLimit({ windowMs: 60_000, limit: 15, standardHeaders: true, legacyHeaders: false }));

// Per-account quotas protect shared AI and publishing credentials from abuse.
// express-rate-limit's in-memory store resets on restart and is per instance.
const aiUserLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator: req => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "AI usage limit reached. Please try again in an hour." }
});
const publishUserLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  limit: 5,
  keyGenerator: req => `user:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Publishing limit reached. Please try again tomorrow." }
});

async function requireUser(req, res, next) {
  try {
    const token = (req.headers.authorization || "").replace(/^Bearer /, "");
    if (!token || !process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) return res.status(401).json({ error: "Please log in to continue." });
    const check = await fetch(process.env.SUPABASE_URL + "/auth/v1/user", { headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token } });
    if (!check.ok) return res.status(401).json({ error: "Your session expired. Please log in again." });
    req.user = await check.json();
    next();
  } catch { res.status(401).json({ error: "Could not verify your account." }); }
}

app.get("/health", (_req, res) => res.json({ ok: true, app: "BizLaunch Studio" }));
app.get("/runtime-config.js", (_req, res) => res.type("application/javascript").send("window.BIZLAUNCH_CONFIG=" + JSON.stringify({ supabaseUrl: process.env.SUPABASE_URL || "", supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "" }) + ";"));

app.post("/api/ai/generate", requireUser, aiUserLimiter, async (req, res) => {
  try {
    if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: "AI is not enabled yet. Add OPENAI_API_KEY in Render environment settings." });
    const body = req.body || {};
    const businessName = typeof body.businessName === "string" ? body.businessName.trim().slice(0, 120) : "";
    const businessType = typeof body.businessType === "string" ? body.businessType.trim().slice(0, 80) : "";
    const location = typeof body.location === "string" ? body.location.trim().slice(0, 120) : "";
    const tone = typeof body.tone === "string" ? body.tone.trim().slice(0, 80) : "";
    if (!businessName || !businessType) return res.status(400).json({ error: "Enter a business name and category." });
    const prompt = "Write accurate website copy for this local business. Do not invent awards, prices, certifications, experience or guarantees. Business: " + businessName + ". Category: " + businessType + ". Location: " + (location || "not supplied") + ". Tone: " + (tone || "professional and friendly") + ". Return JSON keys heroTitle, heroText, ctaText, seoTitle, seoDescription.";
    const response = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { Authorization: "Bearer " + process.env.OPENAI_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ model: process.env.OPENAI_MODEL || "gpt-4.1-mini", messages: [{ role: "system", content: "You are an expert local-business copywriter. Return valid JSON only." }, { role: "user", content: prompt }], response_format: { type: "json_object" }, temperature: 0.7 }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || "AI request failed.");
    res.json(JSON.parse(data.choices?.[0]?.message?.content || "{}"));
  } catch (error) { console.error("AI generation failed:", error.name || "Error"); res.status(500).json({ error: "AI generation failed. Please try again later." }); }
});

app.post("/api/publish", requireUser, publishUserLimiter, async (req, res) => {
  try {
    if (!process.env.NETLIFY_AUTH_TOKEN) return res.status(503).json({ error: "Publishing is not enabled yet. Add NETLIFY_AUTH_TOKEN in Render environment settings." });
    const html = req.body?.html;
    if (typeof html !== "string" || html.length > 2_000_000 || !html.toLowerCase().includes("<!doctype html")) return res.status(400).json({ error: "A valid HTML export is required." });
    const headers = { Authorization: "Bearer " + process.env.NETLIFY_AUTH_TOKEN, "Content-Type": "application/json" };
    let site;
    if (process.env.NETLIFY_SITE_ID) site = { id: process.env.NETLIFY_SITE_ID };
    else {
      const made = await fetch("https://api.netlify.com/api/v1/sites", { method: "POST", headers, body: JSON.stringify({ name: String(req.body.siteName || "bizlaunch-site").toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 48) }) });
      site = await made.json();
      if (!made.ok) throw new Error(site.message || "Could not create Netlify site.");
    }
    const stream = new PassThrough(), chunks = [];
    stream.on("data", chunk => chunks.push(chunk));
    const done = new Promise((resolve, reject) => { stream.on("end", resolve); stream.on("error", reject); });
    const zip = archiver("zip", { zlib: { level: 9 } });
    zip.on("error", error => stream.destroy(error));
    zip.pipe(stream); zip.append(html, { name: "index.html" }); await zip.finalize(); await done;
    const deployed = await fetch("https://api.netlify.com/api/v1/sites/" + site.id + "/deploys", { method: "POST", headers: { Authorization: "Bearer " + process.env.NETLIFY_AUTH_TOKEN, "Content-Type": "application/zip" }, body: Buffer.concat(chunks) });
    const result = await deployed.json();
    if (!deployed.ok) throw new Error(result.message || "Netlify deployment failed.");
    res.json({ url: result.ssl_url || result.url || site.ssl_url || site.url, deployId: result.id });
  } catch (error) { console.error("Publishing failed:", error.name || "Error"); res.status(500).json({ error: "Publishing failed. Please try again later." }); }
});

app.use(express.static("public"));
app.get("*", (_req, res) => res.sendFile(process.cwd() + "/public/index.html"));
const port = process.env.PORT || 3000;
app.listen(port, "0.0.0.0", () => console.log("BizLaunch Studio listening on " + port));
