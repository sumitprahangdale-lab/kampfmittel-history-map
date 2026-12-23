// Fetches one PDF from the fixed document list for the owner, so it can be stored in KAMI (Vercel serverless function).
// Only documents in _docs.js can be requested, and only by the signed-in owner. The file is streamed, not kept here.
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { DOCS } from "./_docs.js";
const MAX = 150 * 1024 * 1024;

// Same public values as in config.js. The database decides who the owner is (is_owner rule), exactly as on the website,
// so this works on preview addresses too and needs no Vercel variables.
const DB = "https://enwlovinynniadfxmlqo.supabase.co", KEY = "sb_publishable_Cc8OrnI53Vg1UAZqByBedQ_lCfyDm7j";
async function owner(req) { // true, false, or null when the check itself failed
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return false;
  try {
    const r = await fetch(DB + "/rest/v1/rpc/is_owner", { method: "POST", headers: { Authorization: "Bearer " + token, apikey: KEY, "content-type": "application/json" }, body: "{}", signal: AbortSignal.timeout(10000) });
    if (r.status === 401 || r.status === 403) return false;
    return r.ok ? (await r.json()) === true : null;
  } catch { return null; }
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "method" });
  const id = String(req.query?.id || ""), url = Object.hasOwn(DOCS, id) ? DOCS[id] : null;
  if (!url) return res.status(404).json({ error: "This document is not in the list." });
  const ok = await owner(req);
  if (ok === null) return res.status(503).json({ error: "The sign-in could not be checked right now. Try again in a moment." });
  if (!ok) return res.status(403).json({ error: "Your sign-in was not accepted. Sign out, sign in again and retry." });
  let up;
  try { up = await fetch(url, { headers: { "user-agent": "KAMI-Atlas/1.0 (document import)", accept: "application/pdf" }, signal: AbortSignal.timeout(55000) }); }
  catch { return res.status(502).json({ error: "The publisher's server did not answer. Open the link and add the file by hand." }); }
  const len = Number(up.headers.get("content-length")) || 0;
  if (!up.ok || !up.body || /text\/html/i.test(up.headers.get("content-type") || "")) { up.body?.cancel().catch(() => {}); return res.status(502).json({ error: `The publisher's server refused the download (${up.status}). Open the link and add the file by hand.` }); }
  if (len > MAX) { up.body.cancel().catch(() => {}); return res.status(413).json({ error: "This file is too large to load here. Open the link and add the file by hand." }); }
  res.setHeader("content-type", "application/pdf");
  res.setHeader("cache-control", "private, no-store");
  if (len && !up.headers.get("content-encoding")) res.setHeader("x-doc-length", String(len));
  res.statusCode = 200;
  let n = 0;
  const limit = async function* (src) { for await (const c of src) { n += c.length; if (n > MAX) throw new Error("too large"); yield c; } };
  try { await pipeline(Readable.fromWeb(up.body), limit, res); }
  catch { res.destroy(); }
}
