"""Shared helpers of the KAMI research agent. Standard library only."""
import json, math, os, re, unicodedata
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "results")
load = lambda *p: json.load(open(os.path.join(ROOT, *p), encoding="utf-8"))
def norm(s):
    s = re.sub(r"\(.*?\)|/.*|,.*", "", str(s or "").lower()).replace("ß", "ss")
    s = "".join(c for c in unicodedata.normalize("NFKD", s.replace("ä", "ae").replace("ö", "oe").replace("ü", "ue")) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")
def km(a, b, c, d):
    return math.hypot((a - c) * 110.6, (b - d) * 111.3 * math.cos(math.radians((a + c) / 2)))
def kind(e): return "g" if e.get("missionClass") == "ground" else "a"
def slug(e): return f'{e["date"]}-{norm(e["place"])}-{kind(e)}'
def events():
    out = []
    for f in ("thor_de", "carter_de", "ground_de"):
        for e in load("data", f + ".json")["events"]: out.append(e)
    for i, e in load("data", "seed.json")["events"].items(): out.append({**e, "id": i})
    return [e for e in out if e.get("date") and e.get("lat") is not None]
def groups():
    g = {}
    for e in events(): g.setdefault(slug(e), []).append(e)
    return g
def results(sub):
    d = os.path.join(RES, sub); out = {}
    if os.path.isdir(d):
        for f in sorted(os.listdir(d)):
            if f.endswith(".json"): out[f[:-5]] = json.load(open(os.path.join(d, f), encoding="utf-8"))
    return out
def sites():
    """All facilities of the 1944 guide: id -> dict"""
    b = load("data", "baedeker.json"); full = load("data", "baedeker_text.json"); out = {}
    for t in b["towns"]:
        for s in t[9]:
            i = f"{t[0]}.{s[0]}"; own = s[5] != "t"
            out[i] = {"id": i, "name": s[1], "type": b["cats"][s[2]], "priority": s[3], "page": s[4], "town": t[1], "region1944": t[5],
                "lat": s[6] if own else t[2], "lon": s[7] if own else t[3], "placed": {"d": "suburb named in the book", "o": "distance given in the book", "t": "town centre only"}[s[5]], "street": s[9], "book": full.get(i, "")}
    return out
def state():
    p = os.path.join(RES, "state.json"); return json.load(open(p)) if os.path.exists(p) else {"towns": {}}
