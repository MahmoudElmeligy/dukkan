import json, os, re, time, urllib.parse, urllib.request
exec(open("tools/fetch_photos.py").read().split(chr(10)+"state = {")[0])
TITLES = {
 "p14": "File:Butterschmalz-3.jpg",
 "p16": "File:Sugar on a blue plate (close up).jpg",
 "p19": "File:Pomegranate Molasses.jpg",
 "p22": "File:Coriander Seeds.jpg",
 "p37": "File:Knafeh from.png",
 "p38": "File:Basboosa.jpg",
 "p41": "File:Rice pudding spoons.jpg",
}
state = json.load(open("tools/photos.json"))
byid = {r["id"]: r for r in state["results"]}
for pid, title in TITLES.items():
    time.sleep(1.5)
    d = api({"titles": title})
    pages = (d.get("query") or {}).get("pages") or {}
    if not pages:
        print("MISS", pid, title); continue
    p = list(pages.values())[0]
    ii = (p.get("imageinfo") or [{}])[0]
    if not ii:
        print("NOINFO", pid); continue
    meta = ii.get("extmetadata") or {}
    path, size = save(ii["thumburl"], pid)
    short = (meta.get("LicenseShortName",{}).get("value") or "")
    artist = re.sub("<[^>]+>", "", (meta.get("Artist",{}).get("value") or "")).strip()[:120]
    byid[pid].update({"img": "/img/%s.jpg" % pid, "bytes": size, "title": p.get("title",""),
        "artist": artist or "غير معروف", "license": short,
        "license_url": meta.get("LicenseUrl",{}).get("value",""),
        "source": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(p.get("title","").replace(" ","_"))})
    print(pid, "restored", p.get("title"), short, size//1024, "KB")
state["results"] = list(byid.values())
json.dump(state, open("tools/photos.json","w"), ensure_ascii=False, indent=1)
