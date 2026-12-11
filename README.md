# Open Modular

**v0.1.0 · Development release**

*Generative bell music by Aaron Koppel / Stereo Images.*

**[Open the player](https://stereo-images.github.io/open_modular/)**

One lead bell plays short, low-register phrases over softer organ voices and automatic bass. An optional drummer adds intermittent 808-style kick, hi-hats and occasional snare at 110–130 BPM. Warm, inviting harmony is the guiding reference: the bell-and-organ arrangement from the earlier 110–130 BPM version, rather than the later four-bell texture.

Open Modular develops separately from [Open](https://github.com/Stereo-Images/open). The original player and its two-track release remain unchanged.

## Listening

1. Visit the **[Open page](https://stereo-images.github.io/open_modular/)** and click **Open** once for each player window you want.
2. Set each player's overall **Performance length**, and choose the root tone in the window you will start from.
3. Optionally click **Add drummer** for one separate drummer window. Its **Drummer level** slider runs from mute to 100% of the restrained mix.
4. Press **Play once** in a melodic player. All open players in that room start together.
5. Keep that window open: it supplies the audio for the whole ensemble. **Stop** in any player stops the ensemble.

The other windows contribute pitched voices without creating duplicate audio outputs. Up to eight melodic windows and one drummer can join. Four melodic windows provide one lead bell, up to three organ voices, and automatic bass; extra players take turns. Closing a supporting window removes future entries while its scheduled sounds finish. Keep the audio-host window open.

Use the same desktop browser, profile, and site for all windows. Root tuning is **110–200 Hz**, default **121 Hz**. Use `?room=name` for a separate ensemble on the same computer. New windows inherit the starting player's Short or Long choice, but individual finite voices retain their own end times. Save the score and reopen all windows after updating.

## Reference arrangement

New performances use **score format 44**; the public project version remains **v0.1.0**. The format-35 bell-and-organ instruments and register underpin a recurring chord form, with separate drummer controls. The reference recording is *Open_Modular_110_130_BPM_10min.wav*. Its exact saved score was not available; this restores the generating arrangement, not a claim of reproducing its particular random performance.

The single lead bell stays within **220–415.3 Hz** and never strikes the same pitch more than **four consecutive times**. It retains a **5 ms attack**, the earlier pitch-relative low-pass filter, and evolving FM envelope. Dry lead notes do not overlap. Up to three softer organ voices support it, avoiding duplicate upper pitch classes and semitone clusters; bass can descend to approximately **E1 (41.2 Hz)**. Each study chooses a recurring four-chord path through Imaj9, ii9, IVmaj9 and vi9. Compatible bass pivots use contrasting roots from the original arrangement.

Each organ voice keeps its own registration, stereo position, slow flange, partially wet filter movement and air. Its original envelope and level remain beneath the bell. The spectral room retains long decays, with no added limiter or normalization.

**Short lasts about 2–3 minutes; Long lasts 10–15 minutes, including the room decay.** New windows share the original study clock. Short uses an opening, one groove, open space and a remembered ending. Long adds a larger main groove, recollection and a groove return before the coda.

The four-chord sequence repeats throughout the study; Long holds each harmony for more blocks. Melodic phrases and economical organ voicings vary over that recurring foundation. Each complete pass has its own seeded FM gesture and depth, giving the bells a related but different color. The coda recalls the opening figure and its first-pass color. The reference pitch-relative bell filter and 5 ms attack stay intact; no continuous dry-bell filter sweep is introduced. Infinite is not offered for new performances; historical Infinite scores remain replayable.

## Drum windows and room motion

The optional drummer follows the reference's seeded **110–130 BPM** passages, with tempo fixed within each passage. Harmony influences kit density. The 808-style kit uses a muffled four-on-the-floor kick, closed/open metallic hats, and occasional snare punctuation: at most one per eight bars, with an 88% offbeat preference. There are no triplets. A remembered four-bar hat motif develops small variations; eight alternating stereo echoes use a dotted-eighth delay and 38% feedback-equivalent decay. The kick settles at 42 Hz through a flat 190 Hz low-pass, with reduced upper partials and a separate twelve-millisecond attack for definition. The kick has a 4 dB input lift and a fifty-millisecond body shoulder, bringing the pulse forward while keeping hats and snare at their previous levels. Its 0–100% level controls the kit and echoes together over a 20 ms ramp. Without a drummer, the pitched ensemble continues alone.

A gentle low-pass strictly **after the shared reverb convolver** adds unsynchronized **0.015–0.035 Hz** motion. Its baseline opens while the actual drum window runs, then dims after the cut, mute or drummer departure, using **12 s opening / 18 s closing time constants**. A subtle **±250 Hz** drift overlays the baseline, keeping the combined cutoff within **1.6–4.5 kHz**. Existing tails continue; the dry bell filter is unchanged. No onset-sampled bell macro brightness is added.

Dry hats sample a separate **40–80 s** wave at each hit, moving their 10 kHz band-pass center by **±8–10%**. The waves retain their phase through silent passages. The new wet low-pass uses Web Audio Q **−3.1 dB** (a flat response); the hat band-pass retains **Q 0.65**. Motion and the original clock are saved with the score for replay and export.

## Keeping a performance

Expand **Keep a performance** in a player to save the captured ensemble score, load a score, replay it, or export WAV. Full-performance generation uses the participating group and its drummer level, or the last group when stopped. Keep the **JSON**: a seed alone does not record live membership or level changes.

Exports are **44.1 kHz, 16-bit stereo WAV**. Rendering retains the complete room, trimming only final padding below −80 dBFS with at least two seconds beyond the dry notes and the last above-threshold sample. Interior gaps are never trimmed. Supported browsers schedule long exports in small batches and release finished voices. Browsers without offline suspension schedule the score upfront; long exports still require substantial memory.

Saved formats **1–18 and 22–43** retain their historical planners and rendering, including the later four-bell experiments. [Format-38 notes](docs/harmonic-variation.md) and [format-39/40 notes](docs/dub-refinements.md) document those earlier experiments. The separate solo player retains its sound and generator.

## Running locally

```sh
git clone https://github.com/Stereo-Images/open_modular.git
cd open_modular
node tests/serve.cjs
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). Opening the HTML directly as a file is insufficient.

The instrument uses the Web Audio API and has no runtime dependencies. Development checks:

```sh
npm ci --ignore-scripts
npm test
npx playwright install --with-deps --only-shell chromium firefox webkit
npm run test:browser
```

See [the testing notes](tests/README.md) for coverage and rendering tolerances. Automated checks verify scheduling and audio properties; listening determines whether the density and phrasing work musically.

## Origins and license

The starting point was the November 6, 2026 modular revision of Open, [b6e6aca](https://github.com/Stereo-Images/open/commit/b6e6acafdf3dfd01612954d8f92e1f6c99583326). This repository develops that instrument independently.

[MIT License](LICENSE). Copyright (c) 2026 Aaron Koppel.
