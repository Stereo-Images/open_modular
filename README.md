# Open Modular

**v0.1.0 · Development release**

*Bell and organ music by Aaron Koppel / Stereo Images.*

**[Open the player](https://stereo-images.github.io/open_modular/)**

One lead bell plays short scale phrases above individually processed organ voices and bass. The original four-window harmonic arrangement can be joined by an optional drummer window with intermittent synthesized 808-style kick, closed hi-hat, and open hi-hat. Each drum passage holds one seed-selected tempo. The kick moves between a clear quarter-note pulse and wider half-time spacing while hats respond to the harmony with ghost notes, displaced accents, and short flurries. Long gaps leave the bell-and-organ ensemble exposed.

Open Modular develops separately from [Open](https://github.com/Stereo-Images/open). The two-track *Open* release was made with the original player. Its music and source repository are unchanged by this experiment.

## Listening

1. Visit the **[Open page](https://stereo-images.github.io/open_modular/)** and click **Open** once for each player window you want.
2. Set each player's overall **Performance length**, and choose the root tone in the window you will start from.
3. Optionally click **Add drummer** for one separate drummer window. Its **Drummer level** slider runs from mute to 100% of the restrained mix.
4. Press **Play once** in a melodic player. All open players in that room start together.
5. Keep that window open: it supplies the audio for the whole ensemble. **Stop** in any player stops the ensemble.

The other windows contribute individual pitched voices without making duplicate audio outputs. They do not need separate Play clicks. Adding a window during playback adds its voice at an upcoming chord boundary. Closing a window other than the audio window removes its voice from future entries; any already scheduled notes and reverb finish. Closing or suspending the audio window stops the ensemble. Press Play in a remaining window to start a new performance; save the score first to keep the previous one.

New windows inherit the **Short, Long, or Infinite setting** of the window that started the performance. The room remembers that choice for later windows until every player is closed. You can still choose different individual lengths while stopped; those choices remain in effect on the next Play. Inheriting a setting does not synchronize end times: a new finite voice starts its own duration when it joins.

Up to eight melodic windows plus one drummer can participate. Up to four upper voices sound together: **one lead bell and up to three organ notes**, with additional windows taking turns. The bell remains above the organ, and the lead moves between windows at chord boundaries while each keeps its stereo position and seeded identity. One window supplies one pitched bell voice; two play bell and organ with automatic bass. Four windows supply the full arrangement. Occasional thinner passages reduce the weight. Bass remains automatic. Percussion requires the separate drummer window; adding it does not replace a pitched voice. It listens for intermittent harmonic entries rather than starting a continuous beat. Close the drummer window to remove its kit and delay tails without stopping the melodic players.

Use the same desktop browser, browser profile, and website for all windows. The root tuning is **110–200 Hz** in 1 Hz steps, default **121 Hz**. Use `?room=name` on the launcher for a separate ensemble. This coordinates windows on one computer, not over a network. Desktop shared-worker support and an HTTP(S) page are required.

**Performance length is separate from phrase length.** Short supplies about 90 seconds of entries, Long chooses 10–30 minutes, and Infinite continues until stopped. Individual finite voices finish at a shared boundary near their target; their last sounds and room tails finish naturally. Chord blocks last 1–7 seconds and retain their original free timing; the drums use a steady grid within each passage, at 110–130 BPM. After an update, save the score and reopen all windows to use the same version.

## Chords and texture

The original format-23 four-window bell and organ notes, timing, and timbres are preserved. Selected bass entries arrive 1.2 seconds later on contrasting IVmaj9 or vi7 roots, only when every held upper note fits the new chord without a minor-ninth or tritone clash. The single bell keeps its **5 ms attack**, evolving FM envelope, short scale runs, and a hard limit of **four consecutive strikes on the same pitch**. Its dry notes do not overlap; their room tails may linger.

The palette includes major/minor ninths, sixth/ninth chords, and suspended ninths. Each supporting organ note has an independent oscillator bank, envelope, stereo position, high-pass filter, slow flange, partially wet filter movement, and airy reverb send. Attacks vary between **220–400 ms**, followed by the original hold and **450 ms** release. Organ levels stay beneath the bell.

Current tuning removes triplet flurries: ornaments use only straight or lightly swung sixteenths. The hi-hat high-pass is now **8.5 kHz** (Q 0.6), and the shared reverb return high-pass is **180 Hz**. The dry bells, organ and bass retain their existing processing. A shared drum bus adds gentle saturation (`tanh(1.4x)/1.4`, 2× oversampling) followed by compression: **−24 dB threshold, 1.5:1 ratio, 12 dB knee, 15 ms attack, 120 ms release**, with a **0.63 output trim (about −4 dB)** to offset the native compressor’s internal gain compensation. Earlier saved scores retain their original processing. The historical rhythm details below describe format 33; new format-34 performances replace its triplets with sixteenths.

The kit stays in **4/4**, with one **110–130 BPM** clock per drum window. Harmony never speeds up or slows down a running window. At the entrance, the conductor reads the actual harmony, bell register and brightness, and bass register, then chooses a seeded integer tempo from this table:

| Harmony and register at entry | Tempo band |
| --- | --- |
| Settled I/IV color, bell below 330 Hz and bass at or below 75 Hz | 110–114 BPM |
| Other settled I/IV color | 115–121 BPM |
| Unsettled color, bell at least 330 Hz and brightness at least 0.55 | 124–130 BPM |
| Other minor, suspended, or moving color | 118–126 BPM |

When the band allows it, the next window differs from the previous one by at least 4 BPM. The same performance seed and players reproduce these decisions. The next **bar**, rather than the audio clock, responds to harmony within a window:

| Harmonic color | Kick and hat behavior | Base flurry chance | Base upbeat-accent chance |
| --- | --- | --- | --- |
| Imaj9, IVmaj9, I6/9, IV6/9 | Half-time kicks on beats 1 and 3 in 65% of bars; otherwise all four beats. Hats favor two widely spaced upbeats and quiet ghosts. | 8% | 12% |
| ii9, vi9, vi7 | Quarter-note kicks, more offbeat hats, and occasional gaps inside the bar. | 42% | 32% |
| V9sus4 | Quarter-note kicks, more sixteenth/triplet flurries and brief open hats. | 60% | 42% |

The color classifier also recognizes borrowed-root labels, but this update adds no borrowed chords to the approved four-window harmony. Flurries alternate between 2–4 sixteenths and three triplets. Triplets, open-hat barks and their choke follow-ups stay exactly on the grid. Other sixteenth ornaments retain seeded 56–59% swing; ghost timing can vary by at most ±4 ms. Coincident hat hits merge into one strike, and a closed choke wins over an open bark.

Kick dynamics use the familiar beat weights [0.58, 0.50, 0.54, 0.50], a 0.94–1.06 shared bar touch, and a 0.88–1.12 per-hit touch. A nearby accented hat adds a 4% kick lift. Window gains apply afterward; final velocity is bounded to 0.38–0.80. This gives the kick and hats a shared accent pattern while every kick remains on an exact quarter-note position. The phone-friendly muffled sound is unchanged: a 150→58 Hz pitch sweep over 12 ms, settling at 48 Hz by 45 ms, through a 360 Hz low-pass (Q 0.5). The 420 ms envelope has a 1.5 ms attack and level 0.112 × velocity. Harmonics 2–6 have relative gains 0.28, 0.08, 0.20, 0.14, and 0.10 and share that sweep, filter and envelope. The 192–288 Hz body helps the kick carry on small speakers.

Closed and open hats share six square oscillators at 205, 304, 370, 523, 541, and 800 Hz, a 10 kHz band-pass (Q 0.65), and an 8.5 kHz high-pass (Q 0.6). These native Web Audio approximations use no samples; the kit contains only kick, closed hat and open hat. Ghost velocity remains 0.18–0.28 with a 10 kHz low-pass; accents use 0.75–0.95 with a 12 kHz low-pass and the window gains below. Closed hats last 40–75 ms. Open barks last 200 ms, followed a sixteenth later by a closed hat that chokes them over 12 ms. Open probability among accents is 12% on settled harmony, 34% on other harmony, or 46% during an unsettled Lift passage. Non-upbeat accents use 35% of the upbeat probability.

The kick is dry. Hats use a 5% reflection at 29 ms, low-passed at 5.5 kHz, plus dotted-eighth ping-pong echoes: 0.75 beat per crossing, 24% first return, 38% level retained per repeat, stereo positions −0.6/+0.6, and an 8 kHz low-pass on every pass. Eight cascaded repeats reproduce this feedback decay with a final 25 ms fade. The graph has no feedback cycle, preserving repeat timing in offline exports. Every echo follows its own window BPM; the silent gap clears the tails before a new tempo starts. Neither drum voice uses the large bell convolver.

Drum windows begin exactly on a bass arrival, first eligible after 1:46 in Long/Infinite or 0:14 in Short. Solo performances use a bell arrival. A seeded 80–120 second silence must pass before the next entrance. Most windows last 24 bars (25 at the fastest tempos to retain at least 45 seconds; 18 in Short); the cut window has up to 90 seconds to find its exit. The four characters repeat over longer performances:

| Window | Hat accent gain | Activity change from harmonic baseline | Kick gain |
| --- | --- | --- | --- |
| Opening | 2.5× | Baseline | 1.00× |
| Gather and cut, first 40 seconds | 2.2× | Flurry probability −12 percentage points; accent probability −6 points; wider gaps | 0.94× |
| Gather and cut, after 40 seconds | 2.9× | Flurry probability +10 points; accent probability +12 points; hold activity until the cut | 1.00× |
| Lift | 3.5× | Flurry probability +12 points; accent probability +10 points | 1.12× |
| Return | 2.4× | Flurry probability −12 points; accent probability −6 points; wider gaps | 1.00× |

Flurry probability is bounded to 0–75%. The cut window does not taper before its exit: after 45 seconds it prefers a bright bell (brightness ≥0.5) in a bass-free block with at most one slow organ voice. After 75 seconds any bright bell is eligible as a fallback. A 5 ms anti-click ramp cuts the kick, hats and **all eight echo returns** exactly on that bell strike. The pitched instruments and their room tails continue. Other windows let their final hits and echoes decay naturally. Finite performances reserve at least 20 seconds after the last drum bar, and Long/Infinite omit a new window if fewer than 45 seconds would fit.

All drums share one conductor and output. Their independent random streams and read-only harmonic cues leave the bell, organ and bass notes, timing, and timbres unchanged. Earlier saved scores and recipes retain their previous drum arrangements and sound.

The organ avoids doubled upper pitch classes and semitone clusters and stays beneath the moving melody. Quiet supporting voices may form whole-tone seconds. Reverberation can overlap a new harmony, and FM overtones can produce beating and tension.

Each window keeps its own seeded identity and stereo position, with gentle drift. Its bell retains an overtone ratio, filter range relative to pitch, and partial balance. **FM curves and depth, envelope body and release, level, carrier detuning, and stereo movement vary between strikes**; attack remains fixed at 5 ms. The bell’s four-point FM envelope also moves within the held note. When supporting the lead, that window has a subtly individualized organ registration and independent seeded effects. Separate seeded streams govern harmony, melodic motion, percussion, and individual sound parameters.

The melodic bell stays within **220–415.30 Hz**, leaving room for the organ below it. Organ notes stay above **110 Hz** and at least three semitones below the bell. Bass stays centered and can reach approximately **E1 (41.2 Hz)**. Existing room tails are never cut or reset.

The frequency-shaped room retains maximum tail lengths of **25 seconds in the low band**, **18 seconds in the body**, and **8 seconds in the highs**. Restrained sends limit accumulation while preserving the tails themselves. Live playback and exported audio use the same synthesis, panning, envelopes, filtering, and room.

## Keeping a performance

Open **Keep a performance** in any player:

- **Save ensemble score** saves the most recent 30 minutes of played events from all voices, including their timbres, FM and amplitude envelopes, and stereo positions.
- **Generate full performance WAV** composes a complete arrangement from the seeds and length settings present at the most recent join. It begins all those players together, independently of how long you have listened. This is a fresh arrangement, not a recording of live joining and leaving.
- Load a saved JSON score to replay all voices in one window, export it, or save it again. A generated full performance also becomes the loaded score in the exporting window.

Keep the **JSON** to reproduce a performance. An ensemble seed alone does not describe live membership changes. Phrase timing, harmony, texture choices, individual bell gestures, and production use dedicated seeded streams. FM variation does not consume the chord-selection stream.

Full exports produce 16-bit stereo WAV at 44.1 kHz. Infinite export generates about 29½ minutes of entries, then the full final room tail, for roughly 30 minutes total. Long targets exceeding that entry limit are capped for export. Rendering finishes the complete room before removing only final padding below −80 dBFS, retaining two seconds beyond the last above-threshold sample and at least two seconds beyond the dry notes. Interior gaps are never trimmed. Format-25 and newer exports schedule in small batches when the browser supports offline suspension, disconnecting finished voices while keeping one continuous room and modulation clock. Browsers without that API schedule the complete score upfront. The complete audio buffer is still required, so long exports need substantial memory.

New performances use **score format 32**; the project remains **v0.1.0**. Saved formats 1–18, 22, 23, 24, 25, 26, 27, 28, 29, 30, and 31 retain their recorded pitches, timing, envelopes, and rendering behavior, including granular passages in saved format-24 scores. Historical chord-block, initial bell-and-organ, format-23 melodic, format-25 phrase, granular, and handoff recipes retain their planners; the latter is documented in [the format-17 notes](docs/handoff-v17.md). The separate solo player retains its generator and sound.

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

## Earlier arrangements

Format 32 brings the kick forward, adds bounded stereo feedback delay to the hats, and adds light swing to hat ornaments while keeping kick timing and pitched music unchanged. Format 31 couples entries to bass arrivals, varies the character of successive drum windows, and prefers exposed bell exits, with deterministic tempo changes between windows. Format 30 replaces only the kit synthesis with 808-style kick and closed/open hats, preserving the harmony, timing, seed tempo, and synced delay. Format 29 adds one reproducible tempo per seed to the original harmony and intermittent kit. Format 28 restores the original format-23 melodic bell-and-organ arrangement and adds the approved intermittent steady kit. Formats 25–27 remain available for saved scores and historical recipes, including the experimental luminous arrangement documented in [its parameter notes](docs/luminous-percussion.md). The original Open repository remains unchanged.

### Separate drummer and exports

New performances use score format 36. The drummer follows the same seeded 110–130 BPM windows, fixed tempo within each passage, and harmonic density rules. Its level is smoothed over 20 ms after the drum compressor, including the hi-hat delay returns. 100% preserves the previous mix; it adds no extra boost. The common audio host still renders every part to keep the ensemble synchronized.

Saved ensemble scores retain drummer participation and level changes as heard. Full-performance WAV generation creates a complete arrangement for the participating group at its current drummer level (or the last group when stopped). Without a drummer, new exports contain only the pitched ensemble. Historical scores retain their original embedded kit.
