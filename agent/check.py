"""Checks every result and rebuilds results/index.json and results/new.json. Exit code 1 lists what must be repaired.
  python3 agent/check.py [--town <id> ...]   marks towns as searched"""
import sys, datetime
from common import *
TIER = {"A", "B", "C", "D"}; RATE = ["disputed", "weak", "moderate", "strong"]
CLASSES = {"heavy", "medium", "fighter-bomber", "fighter", "ground", "unit-move", "other"}
bad = []
def words(s): return len(str(s or "").split())
def common_checks(k, r):
    er = lambda m: bad.append(f"{k}: {m}")
    for f in ("date", "place", "short", "long", "sources", "rating", "why", "researched"):
        if not r.get(f): er(f"{f} is missing")
    if not re.fullmatch(r"19[34]\d-\d\d-\d\d", str(r.get("date"))): er("date must be YYYY-MM-DD")
    if words(r.get("short")) > 60: er("short summary is over 60 words")
    if not 40 <= words(r.get("long")) <= 350: er("long summary must have 40 to 350 words")
    S = r.get("sources") or []; ns = [s.get("n") for s in S]
    if ns != list(range(1, len(S) + 1)): er("sources must be numbered 1, 2, 3 …")
    if [s.get("tier") for s in S] != sorted((s.get("tier") or "?") for s in S): er("sources must be ordered by tier, A first")
    for s in S:
        for f in ("title", "publisher", "origin", "supports"):
            if not s.get(f): er(f"source {s.get('n')}: {f} is missing")
        if s.get("tier") not in TIER: er(f"source {s.get('n')}: tier must be A, B, C or D")
        if s.get("kami") is None and not re.match(r"https?://[^\s/]+\.[^\s]+", str(s.get("url"))): er(f"source {s.get('n')}: needs the url that was opened")
        c = s.get("claims")
        if s.get("kami") is None and c is None and str(r.get("researched", "")) >= "2026-12-24": er(f"source {s.get('n')}: claims are missing (what this source states about date, place, force, aircraft, tons, target)")
        if c is not None:
            if not isinstance(c, dict) or not c: er(f"source {s.get('n')}: claims must be an object with at least one detail")
            else:
                for f, v in c.items():
                    if f not in ("date", "place", "lat", "lon", "force", "aircraft", "aircraftCount", "tons", "target"): er(f"source {s.get('n')}: unknown claim {f}")
                    elif f in ("lat", "lon", "aircraftCount", "tons") and not isinstance(v, (int, float)): er(f"source {s.get('n')}: claim {f} must be a number")
                    elif f == "date" and not re.fullmatch(r"19[34]\d-\d\d-\d\d", str(v)): er(f"source {s.get('n')}: claim date must be YYYY-MM-DD")
                if ("lat" in c) != ("lon" in c): er(f"source {s.get('n')}: claims need both lat and lon")
        if words(s.get("quote")) > 14: er(f"source {s.get('n')}: quote is over 14 words")
    for m in re.findall(r"\[(\d+)\]", str(r.get("long"))):
        if int(m) not in ns: er(f"[{m}] in the long summary has no source")
    if not re.search(r"\[\d+\]", str(r.get("long"))): er("long summary has no [n] references")
    rt = r.get("rating"); org = {s.get("origin") for s in S if s.get("tier") != "D"}; top = any(s.get("tier") in "AB" for s in S)
    if rt not in RATE: er("rating must be strong, moderate, weak or disputed"); return
    if rt == "strong" and not (len(org) >= 2 and top): er("strong needs two independent origins, one of them tier A or B")
    if rt == "moderate" and not (top or len(org) >= 2): er("moderate needs a tier A or B source, or two independent origins")
    for d in r.get("suggestions") or []:
        if d.get("field") not in ("location", "date", "targetType", "summary", "aircraftCount"): er("suggestion: unknown field")
        if not d.get("why") or not d.get("sources") or any(x not in ns for x in d["sources"]): er("suggestion: needs why and source numbers")
        if d.get("field") == "location" and not (isinstance(d.get("lat"), (int, float)) and isinstance(d.get("lon"), (int, float)) and d.get("precision") in ("site", "town", "area")): er("location suggestion needs lat, lon and precision")
def main():
    G = groups(); notes = results("notes"); new = results("new"); ev = events()
    for k, r in notes.items():
        common_checks("notes/" + k, r)
        if k not in G: bad.append(f"notes/{k}: this slug is not a KAMI event")
        elif set(r.get("eventIds") or []) != {e["id"] for e in G[k]}: bad.append(f"notes/{k}: eventIds do not match")
    for k, r in new.items():
        common_checks("new/" + k, r)
        if not (isinstance(r.get("lat"), (int, float)) and isinstance(r.get("lon"), (int, float)) and 47.2 < r["lat"] < 55.6 and 5.5 < r["lon"] < 15.6): bad.append(f"new/{k}: position is not in Germany"); continue
        if r.get("missionClass") not in CLASSES: bad.append(f"new/{k}: missionClass must be one of {sorted(CLASSES)}")
        if r.get("locPrecision") not in ("site", "town", "area"): bad.append(f"new/{k}: locPrecision must be site, town or area")
        if r.get("rating") not in ("strong", "moderate"): bad.append(f"new/{k}: a new event needs rating strong or moderate, otherwise leave it out")
        if not r.get("summary"): bad.append(f"new/{k}: summary is missing")
        twin = [e["id"] for e in ev if e["date"] == r.get("date") and km(e["lat"], e["lon"], r["lat"], r["lon"]) < 5 and kind(e) == kind(r)]
        if twin: bad.append(f"new/{k}: already in KAMI as {twin[0]}; write a note for that event instead")
    st = state()
    if "--town" in sys.argv:
        for t in sys.argv[sys.argv.index("--town") + 1:]: st["towns"][t] = datetime.date.today().isoformat()
    if bad: print("\n".join(bad)); print(f"{len(bad)} problems"); sys.exit(1)
    os.makedirs(RES, exist_ok=True); dump = lambda n, o: json.dump(o, open(os.path.join(RES, n), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    dump("state.json", st); dump("new.json", list({**r, "id": "res-" + k} for k, r in new.items()))
    dump("index.json", {"updated": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), "groups": len(G), "towns": len(st["towns"]),
        "notes": {k: {"ids": r["eventIds"], "date": r["date"], "place": r["place"], "short": r["short"], "rating": r["rating"], "nsrc": len(r["sources"]), "sugg": len(r.get("suggestions") or []), "on": r["researched"]} for k, r in notes.items()}})
    print(f"ok: {len(notes)} notes, {len(new)} new events, {len(st['towns'])} towns searched")
main()
