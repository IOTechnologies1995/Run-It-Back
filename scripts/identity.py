from pathlib import Path
from PIL import Image
import xml.etree.ElementTree as ET

res = Path("android/app/src/main/res")
art = Image.open("public/recursion-icon.jpg").convert("RGB")
for density, size in {"mdpi":48,"hdpi":72,"xhdpi":96,"xxhdpi":144,"xxxhdpi":192}.items():
    folder=res/f"mipmap-{density}"
    folder.mkdir(exist_ok=True)
    for name in ("ic_launcher","ic_launcher_round"):
        art.resize((size,size),Image.Resampling.LANCZOS).save(folder/f"{name}.png")
drawable=res/"drawable"
drawable.mkdir(exist_ok=True)
vector='<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108"><path android:fillColor="#67E8F9" android:pathData="M32,28 L76,28 L76,34 L59,54 L76,74 L76,80 L32,80 L32,74 L49,54 L32,34 Z M40,34 L54,50 L68,34 Z M40,74 L68,74 L54,58 Z" android:fillType="evenOdd"/></vector>'
(drawable/"recursion_foreground.xml").write_text(vector)
(drawable/"recursion_monochrome.xml").write_text(vector.replace("#67E8F9","#FFFFFF"))
for api in (26,33):
    folder=res/f"mipmap-anydpi-v{api}"
    folder.mkdir(exist_ok=True)
    mono='<monochrome android:drawable="@drawable/recursion_monochrome"/>' if api==33 else ''
    for name in ("ic_launcher","ic_launcher_round"):
        (folder/f"{name}.xml").write_text('<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/recursion_background"/><foreground android:drawable="@drawable/recursion_foreground"/>'+mono+'</adaptive-icon>')
values=res/"values"
(values/"recursion_colors.xml").write_text('<resources><color name="recursion_background">#04111B</color></resources>')
for splash in res.glob("drawable*/splash.png"):
    old=Image.open(splash)
    w,h=old.size
    canvas=Image.new("RGB",(w,h),"#04111B")
    n=int(min(w,h)*.48)
    canvas.paste(art.resize((n,n),Image.Resampling.LANCZOS),((w-n)//2,(h-n)//2))
    canvas.save(splash)
