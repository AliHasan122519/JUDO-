# Judo (جودو)

Android app (WebView shell + offline web app) that teaches judo techniques in belt order with Arabic narration.

- **Videos**: real-time 3D stylized animations (not filmed footage). Each technique plays 4 passes (fast → slow → slower → slowest) locked to the 4 narration sections, with red markers on hands and yellow on feet, and a different camera per pass. ≈20 s per technique.
- **Audio**: ElevenLabs Arabic narration for the techniques listed in `content/audio_meta.json`; all others use on-device Arabic text-to-speech. Commentator cheer clips are ElevenLabs; sound effects and the calm "aaah" ambience are synthesized in-app.
- **Accessibility**: audio-first, TalkBack labels, large controls, dark mode.
- **Optional real footage**: put `videos/<technique-id>.mp4` in `web/public/videos/` and list it in `videos/manifest.json` (see below). Only use footage you have the rights to.

## Build
```
cd web && npm ci && node build.mjs        # bundles to android/app/src/main/assets/www
cd ../android && ./gradlew assembleDebug  # app/build/outputs/apk/debug/app-debug.apk
```
The debug APK is signed with the Android debug key (fine for sideloading, not for Play Store). CI: `.github/workflows/build-apk.yml`.

## More narration
`ELEVENLABS_API_KEY=… python3 tools/gen_elevenlabs.py <id>` then `python3 tools/process_audio.py`.

## Credits
Font Cairo (SIL OFL 1.1). three.js (MIT). Everything else generated for this project.
