import http from "node:http";

const PORT = Number(process.env.PORT || 3001);
const API_KEY = process.env.IMPORTLY_API_KEY;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "https://clipcaption-studio.onrender.com";
const API = "https://api.importly.io";

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...headers });
  res.end(JSON.stringify(body));
}
function cors(req, res) {
  const origin = req.headers.origin || "";
  if (origin === ALLOWED_ORIGIN) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}
function isTikTokUrl(value) {
  try {
    const url = new URL(value);
    return ["tiktok.com", "www.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"].includes(url.hostname.toLowerCase())
      && ["http:", "https:"].includes(url.protocol);
  } catch { return false; }
}
async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 12_000) throw new Error("Request is too large.");
  }
  return JSON.parse(raw || "{}");
}
async function importly(path, options = {}) {
  const response = await fetch(API + path, {
    ...options,
    headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false) {
    const error = new Error(body.error || body.message || `Media provider returned ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return body.data || body;
}

const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url || "/", "http://localhost");
  try {
    if (req.method === "GET" && url.pathname === "/healthz") {
      return send(res, 200, { ok: true, providerConfigured: Boolean(API_KEY) });
    }
    if (req.method === "POST" && url.pathname === "/api/tiktok/import") {
      if (!API_KEY) return send(res, 503, { error: "TikTok importing is not connected yet. The server needs its media-provider API key." });
      const body = await readJson(req);
      if (!isTikTokUrl(body.url)) return send(res, 400, { error: "Paste a valid public TikTok video link." });
      const result = await importly("/import", {
        method: "POST",
        body: JSON.stringify({
          url: body.url,
          videoQuality: "720p",
          compatibleCodecs: true,
          maxCostDollars: 0.5
        })
      });
      return send(res, 202, { jobId: result.jobId, status: result.status || "queued" });
    }
    if (req.method === "GET" && url.pathname === "/api/tiktok/status") {
      if (!API_KEY) return send(res, 503, { error: "TikTok importing is not connected yet." });
      const id = url.searchParams.get("id") || "";
      if (!/^[a-zA-Z0-9_-]{8,100}$/.test(id)) return send(res, 400, { error: "Invalid import job." });
      const result = await importly("/import/status?id=" + encodeURIComponent(id));
      const data = result.result || result;
      return send(res, 200, {
        status: result.status || data.status,
        title: data.title || "",
        duration: data.duration || 0,
        costInDollars: data.costInDollars || 0,
        error: result.message || data.message || result.error || ""
      });
    }
    if (req.method === "GET" && url.pathname === "/api/tiktok/file") {
      if (!API_KEY) return send(res, 503, { error: "TikTok importing is not connected yet." });
      const id = url.searchParams.get("id") || "";
      if (!/^[a-zA-Z0-9_-]{8,100}$/.test(id)) return send(res, 400, { error: "Invalid import job." });
      const result = await importly("/import/status?id=" + encodeURIComponent(id));
      const data = result.result || result;
      if ((result.status || data.status) !== "completed" || !data.mediaUrl) {
        return send(res, 409, { error: "Your video is not ready yet." });
      }
      const media = await fetch(data.mediaUrl);
      if (!media.ok || !media.body) return send(res, 502, { error: "The imported video could not be retrieved." });
      res.writeHead(200, {
        "Content-Type": data.mimeType || media.headers.get("content-type") || "video/mp4",
        "Content-Disposition": 'inline; filename="clipcaption-tiktok-import.mp4"',
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": req.headers.origin === ALLOWED_ORIGIN ? ALLOWED_ORIGIN : "null",
        "Vary": "Origin"
      });
      return media.body.pipeTo(new WritableStream({
        write(chunk) { res.write(Buffer.from(chunk)); },
        close() { res.end(); },
        abort() { res.destroy(); }
      }));
    }
    return send(res, 404, { error: "Not found." });
  } catch (error) {
    const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 500;
    return send(res, status, { error: error.message || "The video import failed." });
  }
});

server.listen(PORT, "0.0.0.0", () => console.log(`ClipCaption import API listening on ${PORT}`));
