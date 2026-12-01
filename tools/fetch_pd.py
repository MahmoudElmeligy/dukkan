import json, os, re, sys, time, urllib.parse, urllib.request
from PIL import Image, ImageOps
exec(open("tools/fetch_photos.py").read().split(chr(10)+"state = {")[0])

JOBS = [
 ("p14","سمن بلدي","بقالة","ghee clarified butter"),
 ("p16","سكر ناعم","بقالة","white sugar bowl"),
 ("p17","زيت ذرة","بقالة","corn oil bottle"),
 ("p19","دبس رمان","بقالة","pomegranate molasses bottle"),
 ("p20","مربى مشمش","بقالة","apricot jam jar"),
 ("p22","كزبرة مطحونة","عطارة","ground coriander spice"),
 ("p37","كنافة","حلويات","knafeh dessert"),
 ("p38","بسبوسة","حلويات","basbousa semolina cake"),
 ("p40","معمول","حلويات","maamoul date cookie"),
 ("p41","رز بلبن","حلويات","rice pudding bowl"),
 ("p42","كيك عسل","حلويات","honey cake slice"),
 ("p44","غريبة","حلويات","shortbread cookies"),
 ("p62","بندق","بقالة","hazelnuts"),
 ("p68","بصل","خضار وفاكهة","onions"),
 ("p75","سبانخ","خضار وفاكهة","spinach"),
 ("p77","ليمون بلدي","خضار وفاكهة","lemons"),
 ("p82","مانجو","خضار وفاكهة","mango"),
 ("p83","فراولة","خضار وفاكهة","strawberries"),
 ("p86","رمان","خضار وفاكهة","pomegranate"),
 ("p89","كزبرة خضراء","خضار وفاكهة","coriander cilantro leaves"),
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
