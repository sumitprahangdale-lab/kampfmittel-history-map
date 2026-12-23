// Fetches one PDF from the fixed document list for the owner, so it can be stored in KAMI (Vercel serverless function).
// Only documents in _docs.js can be requested, and only by the signed-in owner. The file is streamed, not kept here.
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { DOCS } from "./_docs.js";
const MAX = 150 * 1024 * 1024;

async function isOwner(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token || !process.env.SUPABASE_URL || !process.env.OWNER_EMAIL) return false;
  try {
    const r = await fetch(process.env.SUPABASE_URL + "/auth/v1/user", { headers: { Authorization: "Bearer " + token, apikey: process.env.SUPABASE_ANON_KEY } });
    return r.ok && String((await r.json()).email || "").toLowerCase() === process.env.OWNER_EMAIL.toLowerCase();
  } catch { return false; }
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "method" });
  const id = String(req.query?.id || ""), url = Object.hasOwn(DOCS, id) ? DOCS[id] : null;
  if (!url) return res.status(404).json({ error: "This document is not in the list." });
  if (!(await isOwner(req))) return res.status(403).json({ error: "Only the owner can load documents. Sign in first." });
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
