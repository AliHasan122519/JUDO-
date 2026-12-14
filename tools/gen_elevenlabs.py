#!/usr/bin/env python3
"""Generate Arabic narration with ElevenLabs for techniques that have no recorded audio yet.
Usage: ELEVENLABS_API_KEY=... python3 tools/gen_elevenlabs.py [technique-id ...]
Reads sections from web/src/data/catalog.js, writes raw mp3 to content/audio_raw/short/<id>.mp3,
then run tools/process_audio.py to compress and compute section boundaries (content/audio_meta.json).
Each section is joined with a pause so the silence detector can find the 4 boundaries.
The key is read from the environment only; never commit it."""
import os, re, sys, json, urllib.request
KEY = os.environ.get("ELEVENLABS_API_KEY"); VOICE = os.environ.get("VOICE_ID", "HTa3O9G0JFDrJougVHOv")
if not KEY: sys.exit("Set ELEVENLABS_API_KEY")
src = open(os.path.join(os.path.dirname(__file__), "..", "web/src/data/catalog.js"), encoding="utf8").read()
entries = re.findall(r"\['([a-z\-]+)', '[a-z]+',.*?\n\s+\[((?:'[^']*',?\s*){4})\]\]", src, re.S)
out = os.path.join(os.path.dirname(__file__), "..", "content/audio_raw/short"); os.makedirs(out, exist_ok=True)
want = set(sys.argv[1:])
for tid, body in entries:
    if want and tid not in want: continue
    secs = re.findall(r"'([^']*)'", body)
    text = " ... ".join(secs)
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}", data=json.dumps({"text": text, "model_id": "eleven_multilingual_v2"}).encode(), headers={"xi-api-key": KEY, "content-type": "application/json", "accept": "audio/mpeg"})
    with urllib.request.urlopen(req) as r, open(os.path.join(out, tid + ".mp3"), "wb") as f: f.write(r.read())
    print("ok", tid)
