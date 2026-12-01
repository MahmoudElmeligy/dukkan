import json, os, re, sys, time, urllib.parse, urllib.request
from PIL import Image, ImageOps

OUT = "/downloads/dukkan/public/img"
UA = "DukkanDemoShop/1.0 (https://dukkan.awel-shoghlana.workers.dev; demo portfolio project) python-urllib"
API = "https://commons.wikimedia.org/w/api.php"

PRODUCTS = [
 ("p01","زيت زيتون بكر ممتاز","بقالة","olive oil bottle"),
 ("p02","عسل نحل جبلي","بقالة","honey jar"),
 ("p03","تمر سيوي فاخر","بقالة","dates fruit"),
 ("p04","جبنة قديمة معتقة","بقالة","cheese wheel"),
 ("p05","فول مدمس بلدي","بقالة","fava beans"),
 ("p06","شاي كيني فاخر","بقالة","black tea leaves"),
 ("p07","قهوة تركي محوجة","بقالة","turkish coffee"),
 ("p08","طحينة بلدي","بقالة","tahini"),
 ("p09","حلاوة طحينية","بقالة","halva"),
 ("p10","مخلل ليمون","بقالة","pickled lemon"),
 ("p11","أرز مصري","بقالة","white rice grains"),
 ("p12","عدس أصفر","بقالة","yellow lentils"),
 ("p13","حمص حب","بقالة","chickpeas"),
 ("p14","سمن بلدي","بقالة","ghee butter"),
 ("p15","دقيق فاخر","بقالة","wheat flour"),
 ("p16","سكر ناعم","بقالة","white sugar"),
 ("p17","زيت ذرة","بقالة","corn oil bottle"),
 ("p18","مكرونة اسباجتي","بقالة","dried pasta spaghetti"),
 ("p19","دبس رمان","بقالة","pomegranate molasses"),
 ("p20","مربى مشمش","بقالة","apricot jam jar"),
 ("p21","كمون مطحون","عطارة","cumin seeds"),
 ("p22","كزبرة مطحونة","عطارة","coriander seeds"),
 ("p23","كركديه","عطارة","dried hibiscus"),
 ("p24","ينسون","عطارة","anise seeds"),
 ("p25","نعناع مجفف","عطارة","dried mint leaves"),
 ("p26","قرفة عيدان","عطارة","cinnamon sticks"),
 ("p27","فلفل أسود حب","عطارة","black peppercorns"),
 ("p28","كركم","عطارة","turmeric powder"),
 ("p29","زنجبيل مجفف","عطارة","dried ginger"),
 ("p30","سمّاق","عطارة","sumac spice"),
 ("p31","حبهان","عطارة","cardamom pods"),
 ("p32","ورق لورا","عطارة","bay leaves"),
 ("p33","بابونج","عطارة","dried chamomile flowers"),
 ("p34","حلبة","عطارة","fenugreek seeds"),
 ("p35","جوزة الطيب","عطارة","nutmeg"),
 ("p36","بسكويت سادة","حلويات","butter cookies"),
 ("p37","كنافة","حلويات","kunafa"),
 ("p38","بسبوسة","حلويات","basbousa"),
 ("p39","بقلاوة","حلويات","baklava"),
 ("p40","معمول","حلويات","maamoul"),
 ("p41","رز بلبن","حلويات","rice pudding"),
 ("p42","كيك عسل","حلويات","honey cake"),
 ("p43","قطايف","حلويات","qatayef"),
 ("p44","غريبة","حلويات","ghraybeh cookies"),
 ("p45","صابون زيت زيتون","منظفات","olive oil soap"),
 ("p46","سائل غسيل أطباق","منظفات","dishwashing liquid"),
 ("p47","كلور","منظفات","bleach bottle"),
 ("p48","منظف أرضيات","منظفات","floor cleaner"),
 ("p49","إسفنج مطبخ","منظفات","cleaning sponge"),
 ("p50","خل أبيض","منظفات","vinegar bottle"),
 ("p51","بيكربونات صوديوم","منظفات","baking soda"),
 ("p52","صابون غسيل","منظفات","laundry soap bar"),
]

GOOD = ("cc0","public domain","cc by","cc-by","pd")
def get(url, timeout=30, tries=5):
    delay = 4
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent":UA})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and i < tries-1:
                time.sleep(delay); delay *= 2; continue
            raise
    raise RuntimeError("gave up")

def api(params):
    params.update({"action":"query","format":"json","prop":"imageinfo",
                   "iiprop":"url|extmetadata|size|mime","iiurlwidth":"1000","gsrnamespace":"6"})
    url = API + "?" + urllib.parse.urlencode(params)
    return json.loads(get(url, 30))

def lic_ok(meta):
    short = (meta.get("LicenseShortName",{}).get("value") or "").lower()
    return any(g in short for g in GOOD) and "nc" not in short and "nd" not in short

def pick(query, used):
    d = api({"generator":"search","gsrsearch":f"filetype:bitmap {query}","gsrlimit":"12"})
    pages = (d.get("query") or {}).get("pages") or {}
    best = None
    for p in sorted(pages.values(), key=lambda x: x.get("index",99)):
        ii = (p.get("imageinfo") or [{}])[0]
        if not ii: continue
        if ii.get("mime") not in ("image/jpeg","image/png"): continue
        if (ii.get("width") or 0) < 600: continue
        meta = ii.get("extmetadata") or {}
        if not lic_ok(meta): continue
        title = p.get("title","")
        if title in used: continue
        short = (meta.get("LicenseShortName",{}).get("value") or "")
        score = 0
        if "cc0" in short.lower() or "public domain" in short.lower(): score += 2
        w,h = ii.get("width",1), ii.get("height",1)
        ar = w/h
        if 0.9 <= ar <= 1.9: score += 2
        elif 0.6 <= ar < 0.9: score += 1
        words = [x for x in re.split(r"\W+", query.lower()) if len(x)>3]
        if any(x in title.lower() for x in words): score += 1
        if best is None or score > best[0]:
            best = (score, p, ii, meta, short)
    return best

def save(img_url, slug):
    raw = get(img_url, 60)
    tmp = f"/tmp/{slug}.img"
    open(tmp,"wb").write(raw)
    im = Image.open(tmp).convert("RGB")
    im = ImageOps.fit(im, (800,600), Image.LANCZOS, centering=(0.5,0.5))
    path = os.path.join(OUT, slug + ".jpg")
    im.save(path, "JPEG", quality=80, optimize=True, progressive=True)
    return path, os.path.getsize(path)

state = {"results": [], "missing": []}
if os.path.exists("/downloads/dukkan/tools/photos.json"):
    try: state = json.load(open("/downloads/dukkan/tools/photos.json"))
    except Exception: pass
results = [r for r in state.get("results", []) if os.path.exists(OUT + "/" + r["id"] + ".jpg")]
done = {r["id"] for r in results}
missing = [m for m in state.get("missing", []) if m[0] not in done]
missing = [m for m in missing if not str(m[3]).startswith("api:HTTP Error 429")]
used_titles = {r["title"] for r in results}
start = int(sys.argv[1]) if len(sys.argv) > 1 else 0
end = int(sys.argv[2]) if len(sys.argv) > 2 else len(PRODUCTS)
for pid, name, cat, query in PRODUCTS[start:end]:
    if pid in done:
        continue
    time.sleep(2)
    try:
        best = pick(query, used_titles)
    except Exception as e:
        missing.append((pid,name,query,"api:"+str(e))); print("ERR",pid,e,flush=True); continue
    if not best:
        missing.append((pid,name,query,"no license-clean result")); print("MISS",pid,name,flush=True); continue
    score, page, ii, meta, short = best
    title = page.get("title","")
    try:
        path, size = save(ii["thumburl"], pid)
    except Exception as e:
        missing.append((pid,name,query,"download:"+str(e))); print("DLERR",pid,e,flush=True); continue
    used_titles.add(title)
    time.sleep(1)
    artist = re.sub("<[^>]+>","", (meta.get("Artist",{}).get("value") or "")).strip()[:120]
    results.append({
        "id":pid,"name":name,"category":cat,"query":query,
        "img":"/img/%s.jpg"%pid,"bytes":size,"title":title,
        "artist":artist or "غير معروف","license":short,
        "license_url":meta.get("LicenseUrl",{}).get("value",""),
        "source":"https://commons.wikimedia.org/wiki/"+urllib.parse.quote(title.replace(" ","_")),
    })
    print(f"{pid} {name} -> {title[:55]} | {short} | {size//1024}KB", flush=True)

json.dump({"results":results,"missing":missing}, open("/downloads/dukkan/tools/photos.json","w"), ensure_ascii=False, indent=1)
print("\nDONE", len(results), "photos;", len(missing), "missing")
for m in missing: print("  missing:", m)
