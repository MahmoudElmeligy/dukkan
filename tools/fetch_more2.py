import json, os, re, sys, time, urllib.parse, urllib.request
from PIL import Image, ImageOps
exec(open("tools/fetch_photos.py").read().split(chr(10)+"state = {")[0])

JOBS = [
 ("p66","خيار","خضار وفاكهة","cucumbers market"),
 ("p67","بطاطس","خضار وفاكهة","potatoes pile"),
 ("p68","بصل","خضار وفاكهة","red onions"),
 ("p72","باذنجان","خضار وفاكهة","eggplants market"),
 ("p73","كوسة","خضار وفاكهة","zucchini squash vegetable"),
 ("p75","سبانخ","خضار وفاكهة","spinach leaves vegetable"),
 ("p79","تفاح","خضار وفاكهة","apples basket"),
 ("p84","بطيخ","خضار وفاكهة","watermelon slice"),
 ("p85","جوافة","خضار وفاكهة","guava whole fruit"),
 ("p88","بقدونس","خضار وفاكهة","parsley leaves"),
 ("p91","كرنب","خضار وفاكهة","cabbage vegetable"),
 ("p93","فاصوليا خضراء","خضار وفاكهة","green beans vegetable"),
 ("p97","زبادي","ألبان","yogurt glass"),
 ("p100","قشطة","ألبان","fresh cream dairy"),
 ("p101","مياه معدنية","مشروبات","mineral water bottle"),
 ("p102","عصير برتقال","مشروبات","orange juice pitcher"),
 ("p103","مياه غازية","مشروبات","soda bottles"),
 ("p104","شوكولاتة","بقالة","chocolate pieces"),
 ("p106","تونة معلبة","بقالة","canned tuna can"),
 ("p107","صلصة طماطم","بقالة","tomato paste can"),
 ("p109","خميرة","بقالة","dry yeast"),
 ("p111","مناديل ورقية","منظفات","paper napkins"),
 ("p112","معجون أسنان","منظفات","toothpaste"),
 ("p114","مسحوق غسيل","منظفات","washing powder box"),
 ("p115","عصير مانجو","مشروبات","mango juice glass"),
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
