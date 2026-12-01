import sys, json
from PIL import Image, ImageDraw
ids = sys.argv[1].split(",")
out = sys.argv[2]
cols = int(sys.argv[3]) if len(sys.argv)>3 else 4
cw, ch = 300, 225
rows = (len(ids)+cols-1)//cols
sheet = Image.new("RGB", (cols*cw, rows*(ch+28)), "white")
d = ImageDraw.Draw(sheet)
for i, pid in enumerate(ids):
    try:
        im = Image.open(f"public/img/{pid}.jpg").convert("RGB").resize((cw-6, ch-6))
    except Exception:
        continue
    x, y = (i%cols)*cw, (i//cols)*(ch+28)
    sheet.paste(im, (x+3, y+3))
    d.text((x+6, y+ch+4), pid, fill="black")
sheet.save(out)
print(out, sheet.size)
