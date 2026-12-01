# 立体书：约束越多，作品越能脱颖而出 — Remotion 复刻

A [Remotion](https://www.remotion.dev/) recreation of the Motion Face clip
《立体书：约束越多，作品越能脱颖而出》 ("Pop-up book: the more constraints, the more a work stands out"),
originally created by **nolangz** as a HyperFrames + Three.js project
([`nolangz/popup-book-constraints`](https://github.com/nolangz/popup-book-constraints)).

- Motion Face recording: `ad1b3f0a-1770-4743-a28f-9a7ad9c378af`
- This recreation: Remotion 4 + `@remotion/three` + Three.js, 1920×1080, 30 fps, 38.2 s

## What happens in the piece

A spoken passage about prompt-writing is staged as a stop-motion pop-up book on a wooden desk:

1. A one-line prompt sheet is fed to an "OMNI" box — and rejected (red ✗ stamp).
2. Two cards （我 / ✦ Gemini) trade chat bubbles; the bubbles condense into a book of prompts.
3. The book opens. Five pull-tabs rise, one per constraint:
   世界观·故事 (a paper seascape with a lighthouse beam and a girl in a yellow raincoat),
   时间跨度 (an unfolding accordion timeline), 时代背景 (1925 / 1965 / 1995 / 2035 era cards),
   画面风格 （剪影 / 网点 / 像素 / 霓虹 style slats), 节奏·声音 (a paper horn and an animated waveform).
   Each tag earns a red ✓.
4. The book is set against a grey "平均水平" (average) card with a big ≠.
5. The machine floods the desk with 34 identical grey pages; the book folds flat —
   then pokes back up, trembles, and bursts open under a spotlight: enough constraints = uniqueness.

Timing, camera keys and caption cues follow the original project's `timeline.js`;
the whole scene is posed as a pure function of 12 fps "held" time for the stop-motion feel,
with paper-fibre textures, per-held-frame jitter and exposure flicker for the handmade look.

## Run it

```bash
npm install

# preview in Remotion Studio
npm start

# render the full video (38.2 s, 1146 frames)
npm run render          # → out/popup-book.mp4

# render a single frame, e.g. frame 660
node scripts/render.mjs still 660 out/still.png
```

`scripts/render.mjs` bundles the project, serves it on 127.0.0.1 and calls the
Remotion renderer API directly. It exists because some sandboxes break the CLI's
port-availability probe (connects to `::`/`0.0.0.0` get accepted by a transparent
proxy, so every port looks taken). In a normal environment,
`npx remotion render PopupBook out/popup-book.mp4` works too.
If no local Chrome Headless Shell is found, Remotion downloads its own browser;
set `BROWSER_EXECUTABLE` to point at a specific binary.

## Layout

- `src/Video.tsx` — composition: ThreeCanvas, caption strip, flicker/grain/vignette, audio
- `src/scene.ts` — the whole pop-up book set and its per-beat posing (pure function of time)
- `src/paper.ts` — canvas-painted paper/wood/backdrop textures (fibre, mottle, worn print)
- `public/audio.mp3` — the reference clip's own audio track (the author's narration + paper foley), kept so captions and beats land on the words; set `SHOW_CAPTIONS` in `src/Video.tsx` for a clean version

## Credits & licence

Recreation made for study and community sharing on Motion Face.
The pop-up-book concept, story beats, timing and handmade-paper techniques come from
nolangz's original project linked above; this code is an independent re-implementation
in a different framework (Remotion instead of HyperFrames).
