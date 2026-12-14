#!/usr/bin/env python3
"""Compress raw ElevenLabs mp3 files and detect section boundaries.
Usage: process_audio.py  (reads content/audio_raw/*.mp3 + content/narration_*.json)
Writes web/public/audio/<id>.mp3 and content/audio_meta.json
"""
import json, glob, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
raw = os.path.join(ROOT, 'content', 'audio_raw')
out = os.path.join(ROOT, 'web', 'public', 'audio')
os.makedirs(out, exist_ok=True)
def load(prefix):
    d = {}
    for f in sorted(glob.glob(os.path.join(ROOT, 'content', prefix + '*.json'))):
        d.update(json.load(open(f, encoding='utf-8')))
    return d
narr_short = {}
for f in sorted(glob.glob(os.path.join(ROOT, 'content', 'narration_*.json'))):
    if 'narration_long_' in f: continue
    narr_short.update(json.load(open(f, encoding='utf-8')))
narr_long = load('narration_long_')
meta_path = os.path.join(ROOT, 'content', 'audio_meta.json')
meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}

def dur(p):
    return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',p]).decode().strip())

def silences(p):
    r = subprocess.run(['ffmpeg','-i',p,'-af','silencedetect=noise=-32dB:d=0.38','-f','null','-'],capture_output=True,text=True)
    s, res = None, []
    for line in r.stderr.splitlines():
        m = re.search(r'silence_start: ([\d.]+)', line)
        if m: s = float(m.group(1))
        m = re.search(r'silence_end: ([\d.]+)', line)
        if m and s is not None:
            res.append((s, float(m.group(1)))); s = None
    return res

def run(variant, narr):
    src = os.path.join(raw, variant)
    for p in sorted(glob.glob(os.path.join(src, '*.mp3'))):
        tid = os.path.basename(p)[:-4]
        if tid not in narr: print('skip', tid); continue
        secs = narr[tid]
        d = dur(p)
        lens = [len(re.sub(r'\s','',x)) for x in secs]
        tot = sum(lens)
        sil = [x for x in silences(p) if x[1]-x[0] >= 0.4 and x[1] < d-0.3]
        bounds = [0.0]
        acc = 0
        for L in lens[:-1]:
            acc += L
            exp = d * acc / tot
            if sil:
                best = min(sil, key=lambda x: abs((x[0]+x[1])/2 - exp))
                b = best[1] - 0.15 if abs((best[0]+best[1])/2-exp) < d*0.12 else exp
            else:
                b = exp
            bounds.append(round(max(b, bounds[-1]+0.8), 2))
        dst_dir = os.path.join(out, variant); os.makedirs(dst_dir, exist_ok=True)
        dst = os.path.join(dst_dir, tid + '.mp3')
        tempo = 1.0
        if variant == 'short':   # fit the 20-second video: narration <= ~18.5 s (+ cheer)
            tempo = max(1.0, min(1.22, d / 18.5))
        af = ['-af', 'atempo=%.3f' % tempo] if tempo > 1.001 else []
        subprocess.run(['ffmpeg','-y','-loglevel','error','-i',p,*af,'-ac','1','-ar','32000','-b:a','40k',dst],check=True)
        bounds = [round(b / tempo, 2) for b in bounds]; d = d / tempo
        meta.setdefault(tid, {})[variant] = {'duration': round(d, 2), 'sections': bounds, 'tempo': round(tempo, 3)}
        print(variant, tid, round(d,1), bounds, os.path.getsize(dst)//1024, 'KB')
meta = {}
run('short', narr_short)
run('long', narr_long)
json.dump(meta, open(meta_path, 'w'), indent=1)
