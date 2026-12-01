import json, os, re, sys, time, urllib.parse, urllib.request
from PIL import Image, ImageOps
exec(open("tools/fetch_photos.py").read().split(chr(10)+"state = {")[0])

JOBS = [
 ("p65","طماطم","خضار وفاكهة","tomatoes"),
 ("p66","خيار","خضار وفاكهة","cucumbers"),
 ("p67","بطاطس","خضار وفاكهة","potatoes"),
 ("p68","بصل","خضار وفاكهة","onions"),
 ("p69","ثوم","خضار وفاكهة","garlic bulbs"),
 ("p70","جزر","خضار وفاكهة","carrots"),
 ("p71","فلفل أخضر","خضار وفاكهة","green bell pepper"),
 ("p72","باذنجان","خضار وفاكهة","eggplant aubergine"),
 ("p73","كوسة","خضار وفاكهة","zucchini courgette"),
 ("p74","بامية","خضار وفاكهة","okra"),
 ("p75","سبانخ","خضار وفاكهة","spinach leaves"),
 ("p76","فجل","خضار وفاكهة","radish"),
 ("p77","ليمون بلدي","خضار وفاكهة","lemons"),
 ("p78","برتقال","خضار وفاكهة","oranges"),
 ("p79","تفاح","خضار وفاكهة","apples"),
 ("p80","موز","خضار وفاكهة","bananas"),
 ("p81","عنب","خضار وفاكهة","grapes"),
 ("p82","مانجو","خضار وفاكهة","mango fruit"),
 ("p83","فراولة","خضار وفاكهة","strawberries"),
 ("p84","بطيخ","خضار وفاكهة","watermelon"),
 ("p85","جوافة","خضار وفاكهة","guava fruit"),
 ("p86","رمان","خضار وفاكهة","pomegranate fruit"),
 ("p87","خس","خضار وفاكهة","lettuce head"),
 ("p88","بقدونس","خضار وفاكهة","parsley bunch"),
 ("p89","كزبرة خضراء","خضار وفاكهة","coriander leaves"),
 ("p90","شبت","خضار وفاكهة","dill herb"),
 ("p91","كرنب","خضار وفاكهة","cabbage head"),
 ("p92","قرنبيط","خضار وفاكهة","cauliflower head"),
 ("p93","فاصوليا خضراء","خضار وفاكهة","green beans"),
 ("p94","بسلة خضراء","خضار وفاكهة","green peas pods"),
 ("p95","لبن طازج","ألبان","milk bottle glass"),
 ("p96","جبنة بيضاء","ألبان","white cheese feta"),
 ("p97","زبادي","ألبان","yogurt bowl"),
 ("p98","بيض","ألبان","chicken eggs carton"),
 ("p99","زبدة","ألبان","butter block"),
 ("p100","قشطة","ألبان","cream bowl"),
 ("p101","مياه معدنية","مشروبات","bottled water"),
 ("p102","عصير برتقال","مشروبات","orange juice glass"),
 ("p103","مياه غازية","مشروبات","carbonated water bottle"),
 ("p104","شوكولاتة","بقالة","chocolate bar"),
 ("p105","شيبسي","بقالة","potato chips"),
 ("p106","تونة معلبة","بقالة","canned tuna"),
 ("p107","صلصة طماطم","بقالة","tomato paste jar"),
 ("p108","ملح","بقالة","salt crystals"),
 ("p109","خميرة","بقالة","baker yeast"),
 ("p110","مكرونة بيني","بقالة","penne pasta"),
 ("p111","مناديل ورقية","منظفات","paper towels roll"),
 ("p112","معجون أسنان","منظفات","toothpaste tube"),
 ("p113","شامبو","منظفات","shampoo bottle"),
 ("p114","مسحوق غسيل","منظفات","laundry powder"),
 ("p115","عصير مانجو","مشروبات","mango juice"),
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
