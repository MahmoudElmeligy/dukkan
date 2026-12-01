import json, os, re, sys, time, urllib.parse, urllib.request
from PIL import Image, ImageOps
exec(open("tools/fetch_photos.py").read().split(chr(10)+"state = {")[0])

JOBS = [
 ("p18","مكرونة اسباجتي","بقالة","spaghetti dried pasta"),
 ("p34","حلبة","عطارة","fenugreek"),
 ("p35","جوزة الطيب","عطارة","nutmegs"),
 ("p46","سائل غسيل أطباق","منظفات","washing-up liquid"),
 ("p47","مطهّر كلور","منظفات","chlorine bleach"),
 ("p48","منظف أرضيات","منظفات","floor cleaner"),
 ("p50","خل أبيض","منظفات","vinegar bottle"),
 ("p51","بيكربونات صوديوم","منظفات","sodium bicarbonate"),
 ("p52","صابون غسيل","منظفات","laundry soap"),
 ("p53","لوز مقشر","بقالة","almonds bowl"),
 ("p54","فستق حلبي","بقالة","pistachio nuts"),
 ("p57","مشمش مجفف","بقالة","dried apricots"),
 ("p64","بسلة مجففة","بقالة","dried peas"),
]
state = json.load(open("tools/photos.json"))
byid = {r["id"]: r for r in state["results"]}
used = {r["title"] for r in state["results"]}
start = int(sys.argv[1]) if len(sys.argv) > 1 else 0
end = int(sys.argv[2]) if len(sys.argv) > 2 else len(JOBS)
for pid, name, cat, query in JOBS[start:end]:
    if pid in byid and os.path.exists(OUT + "/" + pid + ".jpg") and byid[pid].get("query") == query:
        continue
    time.sleep(2)
    try:
        best = pick(query, used)
    except Exception as e:
        print("ERR", pid, e, flush=True); continue
    if not best:
        print("MISS", pid, name, query, flush=True); continue
    score, page, ii, meta, short = best
    title = page.get("title", "")
    try:
        path, size = save(ii["thumburl"], pid)
    except Exception as e:
        print("DLERR", pid, e, flush=True); continue
    used.add(title)
    artist = re.sub("<[^>]+>", "", (meta.get("Artist", {}).get("value") or "")).strip()[:120]
    byid[pid] = {"id": pid, "name": name, "category": cat, "query": query, "img": "/img/%s.jpg" % pid,
                 "bytes": size, "title": title, "artist": artist or "غير معروف", "license": short,
                 "license_url": meta.get("LicenseUrl", {}).get("value", ""),
                 "source": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"))}
    print(f"{pid} {name} -> {title[:55]} | {short} | {size//1024}KB", flush=True)
    time.sleep(1)
state["results"] = list(byid.values())
json.dump(state, open("tools/photos.json", "w"), ensure_ascii=False, indent=1)
print("TOTAL", len(state["results"]))
