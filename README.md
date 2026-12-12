# Open Modular

**v0.1.0 · Development release**

*Generative bell music by Aaron Koppel / Stereo Images.*

**[Open the player](https://stereo-images.github.io/open_modular/)**

One lead bell plays short, low-register phrases over softer organ voices and automatic bass. An optional drummer adds intermittent 808-style kick, hi-hats, occasional snare at 110–130 BPM. Warm, inviting harmony is the guiding reference: the bell-and-organ arrangement from the earlier 110–130 BPM version, rather than the later four-bell texture.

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

New performances use **score format 55**. The public project version remains **v0.1.0**. The format-35 bell-and-organ instruments and register underpin a recurring chord form, with separate drummer controls. The reference recording is *Open_Modular_110_130_BPM_10min.m4a*. Its measured opening pitches and timings match the earlier seed-42 arrangement at a 121 Hz root, with player seeds 81, 217, 353 and 489. The new seed-42 Luminous opening restores its first two pitch sets and original organ controls. The later recurring harmony, beat grid and drum structure remain the newer composition; the complete reference recording is not reproduced verbatim.

The single lead bell stays within **220–415.3 Hz** and never strikes the same pitch more than **four consecutive times**. It retains a **5 ms attack** and evolving FM envelope. The restored pitch-relative low-pass has a **10% lower cutoff**, an absolute **1.4 kHz ceiling**, and a flat response for a softer upper-mid edge. FM index is capped at **0.9**. Modest seeded strike-level variation and a slightly greater reverb send shade repeated notes; the cutoff stays fixed throughout each note. Dry lead notes do not overlap. Bell, organ and bass attacks share the drum clock: they fall on beats or eighth-note offbeats, including delayed bass entries. Block lengths follow that grid, while the warm envelopes and full room decays remain. The clock continues during drum rests, and tempo changes begin at shared beat boundaries. Up to three softer organ voices support it, avoiding duplicate upper pitch classes and semitone clusters; bass can descend to approximately **E1 (41.2 Hz)**. Each study chooses one recurring four-chord route and keeps its tonal center throughout. Bass inversions stay inside the current chord.

Ordinary Play draws fresh player seeds from eight bell profiles with different overtone ratios, brightness and detuning. The opening lead’s identity stays with the whole piece when players rotate, so a sharper bell does not arrive in the latter half. Each chord pass still has its own FM shape, but its peak depth cannot exceed the opening’s; strike brightness cannot rise above the opening either. Sparse organ passages do not automatically turn up the bell. Small seeded velocity changes and the closing fade remain. Saved scores preserve all of these choices.

All three harmonic routes use the reference organ texture: the original seeded registration, stereo position, slow flange, partially wet filter movement and air. Its **0.18–0.4 s** attack, **0.45 s** release, original quiet level and **30% room send** are restored. Rich opening chords use a full rootless shell when the register and player count permit, rather than a single organ note. Supporting voices remain through open space, recollection and coda; the sparse slot and coda use one organ voice. Density is chosen before voice leading, so section changes do not arbitrarily delete notes from a completed voicing. Bell and organ levels gradually recede in the closing passage. The spectral room retains long decays and the drum-coupled wet motion described below, with no added limiter or normalization.

**Short lasts about 2–3 minutes; Long lasts 10–15 minutes, including the room decay.** New windows share the original study clock. Short uses an opening, one groove, open space and a remembered ending. Long moves from opening to first groove, open space, main groove, recollection and coda. Its main groove continues into recollection on the same clock, thinning toward the ending instead of restarting after another long dropout.

New performances choose roughly equally among three harmonic climates. These examples use C for readability; the root control sets the actual tuning.

| Route | Chord sequence | Example in C |
| --- | --- | --- |
| Luminous | Imaj9 → ii7 → IVsus2 → vi9 | Cmaj9 → Dm7 → Fsus2 → Am9 |
| Cool Dorian | i9 → IV6 → v9 → isus2 | Cm9 → F6 → Gm9 → Csus2 |
| Borrowed light | Imaj9 → iii7 → bVIImaj9 → Isus2 | Cmaj9 → Em7 → B♭maj9 → Csus2 |

The luminous route retains the earlier I–ii–IV–vi direction. Dorian uses a minor tonic, major IV and minor v; Borrowed light introduces one B♭-major color before returning through the suspended tonic. No route modulates or substitutes a different progression in later sections.

The four slots alternate richer and sparser voicings. A sus2 slot has at most one organ voice beneath the bell, with no third or seventh added; bass can continue underneath. Rich slots vary between two and three organ voices as passes return, within the available pitch classes and register. Organ voicings omit the chord root and use the reference’s economical voice leading; thirds, sevenths and ninths emerge from those shells instead of forcing a ninth into every full voicing. Seventh chords naturally use fewer voices than ninth chords. The bass supplies the root or a planned inversion, and the lead can use the root melodically. Bass establishes the roots on the first pass, then occasionally uses a fifth or third in the same chord, held through that harmonic span; the borrowed chord keeps its root.

Dwell is uneven but beat-aligned: Short gives a chord one to three bell attacks, while Long gives it three to six. Different passes redistribute these dwell counts without changing the chord order. Melodic phrases and economical organ voicings vary over that recurring foundation. Each complete pass has its own seeded FM gesture and bounded depth, giving the same warm bell a related but different color. Later recollections fit the opening figure to the current chord, keeping its original pitches wherever compatible; they do not interrupt the route. The coda restores the first-pass FM color. The reference bell profile and 5 ms attack remain, with the static filter shading described above; no continuous dry-bell filter sweep is introduced. Infinite is not offered for new performances; historical Infinite scores remain replayable.

Long performances gradually expand the organ during the second rhythmic stretch, then withdraw that expansion through the closing recollection. The lowest organ voice gains a quiet octave foundation above the bass register. The organ adds modest lower-harmonic warmth, wider stereo placement and a 5% filter opening. This leaves the opening, Short performances and bell melody unchanged.

## Drum windows and room motion

The optional drummer follows the reference's seeded **110–130 BPM** passages, with tempo fixed within each passage. Its 808-style kit establishes a dry foreground against the wet bells and organ. The kick establishes quarter notes during the active grooves. Across Long’s closing recollection, it thins to half notes, then occasional downbeats, then silence. Snare punctuation stops, and hats lose density and level as the coda approaches. Closed/open metallic hats retain a remembered four-bar motif, with offbeat pickups, brief sixteenth-note flurries and deliberate holes; at most six hats sound per bar. Occasional snare punctuation stays sparse: at most one per eight bars, with an 88% offbeat preference. Drum attacks use exact sixteenth-note subdivisions of the same clock, with no timing jitter or triplets.

Long performances with a drummer add one muted three-tap snare pickup before the second rhythmic stretch. The taps occupy the last one-and-a-half beats, rise gently in level, and finish half a beat before the entry. Short performances and ordinary chord changes receive no pickup.

The hats alternate fuller phrases with quieter eight-bar passages on beats two and four. In Long, the drummer varies a few bars between 48% and 76% of the way from the second groove’s entrance to the start of the fade. A short open offbeat closes on the next sixteenth. A three-stroke closed figure leans on its middle note and falls away. The seed chooses which comes first in each eight-bar phrase. Only whole bars qualify, and the drummer skips an open figure that would land on the snare.

In the seed-42 *Luminous* arrangement, this changes six bars between 7:00 and 8:00. Other seeds follow their own tempo and section length. Short, the first groove and the closing fade keep their original phrasing. Both hat sounds and their echoes stay at 70% of their earlier level. The ride remains silent.

The muted kick settles at **42 Hz** through a flat **160 Hz** low-pass. Its upper body harmonics are reduced, and a separate damper fades the sustained body out within **300 ms**. The independent **12 ms** attack retains its level and shape, so the pulse stays defined while the body is quieter, darker and shorter. Its existing **6 dB** dry lift remains. Hats gain **14 dB** on their dry path, a brief **6 ms** body shoulder and a small seeded noise component alongside the six-oscillator metallic bank; their high-pass opens to **5.5 kHz**. The shared kit compressor is removed for new performances so the kick does not duck the hat attacks. Gentle saturation still rounds the combined kit peaks.

Eight alternating hat echoes retain their dotted-eighth timing and 38% feedback-equivalent decay. They branch before the new dry gains, making the immediate hits more prominent relative to their echoes. The drummer's **0–100%** level controls the whole kit and echoes together over a **20 ms** ramp. Without a drummer, the pitched ensemble continues alone.

A gentle low-pass strictly **after the shared reverb convolver** adds unsynchronized **0.015–0.035 Hz** motion. Its baseline opens while the actual drum window runs, then dims after the cut, mute or drummer departure, using **12 s opening / 18 s closing time constants**. A subtle **±250 Hz** drift overlays the baseline, keeping the combined cutoff within **1.6–4.5 kHz**. Existing tails continue; this motion never sweeps the dry bell filter. No onset-sampled bell macro brightness is added.

Dry hats sample a separate **40–80 s** wave at each hit, moving their 10 kHz band-pass center by **±8–10%**. The waves retain their phase through silent passages. The new wet low-pass uses Web Audio Q **−3.1 dB** (a flat response); the hat band-pass retains **Q 0.65**. Motion and the original clock are saved with the score for replay and export.

## Keeping a performance

Expand **Keep a performance** in a player to save the captured ensemble score, load a score, replay it, or export WAV. Full-performance generation uses the participating group and its drummer level, or the last group when stopped. Keep the **JSON**: a seed alone does not record live membership or level changes.

Exports are **44.1 kHz, 16-bit stereo WAV**. Rendering retains the complete room, trimming only final padding below −80 dBFS with at least two seconds beyond the dry notes and the last above-threshold sample. Interior gaps are never trimmed. Supported browsers schedule long exports in small batches and release finished voices. Browsers without offline suspension schedule the score upfront; long exports still require substantial memory.

Saved formats **1–18 and 22–54** retain their historical planners and rendering, including the later four-bell experiments. [Format-38 notes](docs/harmonic-variation.md) and [format-39/40 notes](docs/dub-refinements.md) document those earlier experiments. The separate solo player retains its sound and generator.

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
