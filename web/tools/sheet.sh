#!/bin/bash
# usage: sheet.sh id "t1,t2,.." "yaw,pitch,dist,fov,focus" out.png
cd /home/user/JUDO-/web
OUT=/tmp/claude-0/s/264632206102/scratchpad/dev node build.mjs --dev >/dev/null && node tools/shots.mjs "$1" "$2" "$3" sh >/dev/null 2>&1
python3 - "$2" "$4" <<'PY'
import sys
from PIL import Image
n=len(sys.argv[1].split(','))
d='/tmp/claude-0/s/264632206102/scratchpad/'
ims=[Image.open(d+f'sh_{i}.png') for i in range(n)]
w,h=ims[0].size
cols=3 if n>4 else 2
rows=(n+cols-1)//cols
m=Image.new('RGB',(w*cols,h*rows))
for i,im in enumerate(ims): m.paste(im,((i%cols)*w,(i//cols)*h))
m=m.resize((int(w*cols*0.55),int(h*rows*0.55))); m.save(sys.argv[2])
PY
