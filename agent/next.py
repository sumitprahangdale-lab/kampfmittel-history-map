"""What to research next, with everything KAMI already knows about it.
  python3 agent/next.py events 12      next attacks or actions to check
  python3 agent/next.py towns 2        next towns to search for missing events
  python3 agent/next.py sites 15       next facilities (factories, yards, power stations) to describe"""
import sys, os, re, json
from common import *
HOME = (48.78, 9.18)  # Stuttgart: nearest first, later the most heavily attacked places
MON = "January February March April May June July August September October November December".split()
def pages():
    titles = {v.get("sha256"): (k, v["title"]) for k, v in load("data", "seed.json")["sources"].items()}
    for f in load("data", "pages", "index.json"):
        if f.startswith("bomber"): continue
        p = os.path.join(ROOT, "data", "pages", f + ".json")
        if os.path.exists(p):
            d = json.load(open(p, encoding="utf-8")); yield titles.get(f, (f[:12], d.get("title", f)))[1], d["pages"]
def datepat(d):
    y, m, t = d.split("-"); M = MON[int(m) - 1]; t = int(t)
    return re.compile(rf"\b0?{t}(?:st|nd|rd|th)?\s+{M[:3]}|{M[:3]}[a-z]*\.?\s+0?{t}\b|\b0?{t}\.\s?0?{int(m)}\.|\b0?{int(m)}/0?{t}/\s?(?:19)?{y[2:]}", re.I)
def weight(l): return sum(e.get("tonsTotal") or 0 for e in l) + 20 * len(l)
def main():
    what, n = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 10
    if what == "events":
        done = results("notes"); G = {k: l for k, l in groups().items() if k not in done}
        def order(it):
            e = it[1][0]; d = km(*HOME, e["lat"], e["lon"]); return (0 if d <= 20 else 1 if d <= 100 else 2, -weight(it[1]))
        docs = list(pages())
        for k, l in sorted(G.items(), key=order)[:n]:
            e = l[0]; pl = re.split(r"[ (/,-]", e["place"])[0]; rx = datepat(e["date"]); hits = []
            for title, pg in docs:
                for i, t in enumerate(pg):
                    if len(hits) < 6 and pl.lower() in t.lower() and rx.search(t):
                        j = t.lower().find(pl.lower()); hits.append({"document": title, "page": i + 1, "text": re.sub(r"\s+", " ", t[max(0, j - 220):j + 260])})
            print(json.dumps({"slug": k, "eventIds": [x["id"] for x in l], "date": e["date"], "place": e["place"], "lat": e["lat"], "lon": e["lon"],
                "records": [{a: x.get(a) for a in ("id", "sourceId", "summary", "quote", "page", "sourceUrl", "force", "mission", "aircraft", "aircraftCount", "tonsHE", "tonsIC", "targetType", "unit", "locPrecision") if x.get(a) is not None} for x in l],
                "mentionsInKamiDocuments": hits}, ensure_ascii=False, indent=1))
    elif what == "sites":
        done = results("sites"); A = sites(); ev = events(); docs = list(pages()); rank = {4: 4, 1: 3, 2: 2, 3: 1}
        tw = {}
        for s in A.values(): tw[s["town"]] = tw.get(s["town"], 0) + rank.get(s["priority"], .2)
        def order(s):
            d = km(*HOME, s["lat"], s["lon"]); near = 0 if d <= 25 else 1 if d <= 100 else 2
            return (near, -tw[s["town"]] if near else 0, s["town"] if near else "", -rank.get(s["priority"], 0), s["id"])
        SKIP = {"railway", "centre", "marshalling", "yards", "yard", "goods", "repair", "shops", "power", "station", "stations", "gas", "works", "substation", "deutsche", "vereinigte", "gebrüder", "gebruder", "the", "inland", "port", "harbour", "water", "main", "transformer"}
        for s in sorted((s for s in A.values() if s["id"] not in done), key=order)[:n]:
            key = next((w for w in re.findall(r"[A-ZÄÖÜ][\wäöüß]{3,}", s["name"]) if w.lower() not in SKIP and norm(w) not in norm(s["town"])), None)
            hits = []; att = []
            if key:
                att = [f'{e["date"]} ({e["id"]}): {e.get("summary","")[:170]}' for e in ev if key.lower() in (e.get("summary", "") + str(e.get("quote", ""))).lower() and km(e["lat"], e["lon"], s["lat"], s["lon"]) < 15][:12]
                pl = re.split(r"[ (/,-]", s["town"])[0].lower()
                for title, pg in docs:
                    for i, t in enumerate(pg):
                        if len(hits) >= 4: break
                        low = t.lower(); j = low.find(key.lower())
                        if j >= 0 and pl in low[max(0, j - 400):j + 400]: hits.append({"document": title, "page": i + 1, "text": re.sub(r"\s+", " ", t[max(0, j - 200):j + 240])})
            print(json.dumps({**s, "kamiAttacksNamingIt": att, "mentionsInKamiDocuments": hits}, ensure_ascii=False, indent=1))
    else:
        done = state()["towns"]; ev = events(); new = results("new").values()
        T = [t for t in load("data", "baedeker.json")["towns"] if t[0] not in done and 47.2 < t[2] < 55.1 and 5.8 < t[3] < 15.1]
        w = lambda t: sum({4: 4, 1: 3, 2: 2, 3: 1}.get(s[3], .2) for s in t[9])
        T.sort(key=lambda t: (0 if km(*HOME, t[2], t[3]) <= 60 else 1, -w(t)))
        for t in T[:n]:
            near = sorted({(e["date"], e.get("summary", "")[:110]) for e in list(ev) + list(new) if km(t[2], t[3], e["lat"], e["lon"]) <= 6})
            print(json.dumps({"town": t[0], "name": t[1], "lat": t[2], "lon": t[3], "knownEvents": [f"{a}: {b}" for a, b in near]}, ensure_ascii=False, indent=1))
main()
