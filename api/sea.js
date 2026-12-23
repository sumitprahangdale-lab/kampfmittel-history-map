// Open sea data for the Offshore Study Desk (Vercel serverless function).
// Passes a few fixed, public EMODnet requests through, so the browser is not blocked by cross-site rules.
// Only the layers and hosts below can be reached; every value is checked. No key and no personal data involved.
const HA = "https://ows.emodnet-humanactivities.eu/wfs";
const DEPTH = "https://rest.emodnet-bathymetry.eu/depth_profile";
const GEO = "https://drive.emodnet-geology.eu/geoserver/gtk/wms";
const LAYERS = new Set(["munitions", "munitionspoly", "militaryareaspoly", "windfarmspoly", "wwshipwrecks"]);

const nums = (s, n) => { const a = String(s || "").split(",").map(Number); return a.length === n && a.every(Number.isFinite) ? a : null; };
const okLon = v => Math.abs(v) <= 180, okLat = v => Math.abs(v) <= 90;

export function target(q) {
  if (q.op === "wfs") {
    const b = nums(q.bbox, 4);
    if (!LAYERS.has(q.layer) || !b || !okLon(b[0]) || !okLat(b[1]) || !okLon(b[2]) || !okLat(b[3]) || b[2] <= b[0] || b[3] <= b[1]) return null;
    if (b[2] - b[0] > 20 || b[3] - b[1] > 12) return null;
    return `${HA}?SERVICE=WFS&VERSION=1.0.0&REQUEST=GetFeature&TYPENAME=emodnet:${q.layer}&MAXFEATURES=4000&OUTPUTFORMAT=application/json&BBOX=${b.join(",")}`;
  }
  if (q.op === "profile") {
    const pts = String(q.line || "").split(";").map(p => nums(p, 2));
    if (pts.length !== 2 || pts.some(p => !p || !okLon(p[0]) || !okLat(p[1]))) return null;
    return `${DEPTH}?geom=${encodeURIComponent("LINESTRING(" + pts.map(p => p.join(" ")).join(",") + ")")}`;
  }
  if (q.op === "sediment") {
    const p = nums(q.at, 2);
    if (!p || !okLon(p[0]) || !okLat(p[1])) return null;
    const d = 0.01, bb = [p[0] - d, p[1] - d, p[0] + d, p[1] + d].map(v => v.toFixed(5));
    return `${GEO}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetFeatureInfo&LAYERS=gtk:seabed_substrate_250k&QUERY_LAYERS=gtk:seabed_substrate_250k&SRS=EPSG:4326&BBOX=${bb.join(",")}&WIDTH=11&HEIGHT=11&X=5&Y=5&INFO_FORMAT=text/plain&FEATURE_COUNT=1`;
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "method" });
  const url = target(req.query || {});
  if (!url) return res.status(400).json({ error: "bad_request" });
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
    if (!r.ok) return res.status(502).json({ error: "source_" + r.status });
    const text = await r.text();
    if (req.query.op === "sediment") {
      const m = text.match(/folk_5cl_txt\s*=\s*([^\n]+)/);
      res.setHeader("Cache-Control", "public, s-maxage=604800, max-age=86400");
      return res.status(200).json({ cls: m ? m[1].trim() : null });
    }
    JSON.parse(text); // an XML error page must not be cached as data
    res.setHeader("Cache-Control", "public, s-maxage=86400, max-age=3600");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(200).send(text);
  } catch (e) {
    return res.status(502).json({ error: "source_unreachable" });
  }
}
