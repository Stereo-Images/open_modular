# Open Modular

**v0.1.0 · Development release**

*Bell and organ music by Aaron Koppel / Stereo Images.*

**[Open the player](https://stereo-images.github.io/open_modular/)**

One lead bell plays short scale phrases above individually processed organ voices and bass. The original four-window harmonic arrangement is joined by intermittent synthesized 808-style kick, closed hi-hat, and open hi-hat. The kick marks all four beats at a seed-selected tempo while subtle accents and small hat flurries keep the rhythm moving. Long gaps leave the bell-and-organ ensemble exposed.

Open Modular develops separately from [Open](https://github.com/Stereo-Images/open). The two-track *Open* release was made with the original player. Its music and source repository are unchanged by this experiment.

## Listening

1. Visit the **[Open page](https://stereo-images.github.io/open_modular/)** and click **Open** once for each player window you want.
2. Set each player's overall **Performance length**, and choose the root tone in the window you will start from.
3. Press **Play once** in any player. All open players in that room start together.
4. Keep that window open: it supplies the audio for the whole ensemble. **Stop** in any player stops the ensemble.

The other windows contribute individual pitched voices without making duplicate audio outputs. They do not need separate Play clicks. Adding a window during playback adds its voice at an upcoming chord boundary. Closing a window other than the audio window removes its voice from future entries; any already scheduled notes and reverb finish. Closing or suspending the audio window stops the ensemble. Press Play in a remaining window to start a new performance; save the score first to keep the previous one.

New windows inherit the **Short, Long, or Infinite setting** of the window that started the performance. The room remembers that choice for later windows until every player is closed. You can still choose different individual lengths while stopped; those choices remain in effect on the next Play. Inheriting a setting does not synchronize end times: a new finite voice starts its own duration when it joins.

Up to eight windows can participate. Up to four upper voices sound together: **one lead bell and up to three organ notes**, with additional windows taking turns. The bell remains above the organ, and the lead moves between windows at chord boundaries while each keeps its stereo position and seeded identity. One window supplies one pitched bell voice; two play bell and organ with automatic bass. Four windows supply the full arrangement. Occasional thinner passages reduce the weight. Bass and percussion need no extra window.

Use the same desktop browser, browser profile, and website for all windows. The root tuning is **110–200 Hz** in 1 Hz steps, default **121 Hz**. Use `?room=name` on the launcher for a separate ensemble. This coordinates windows on one computer, not over a network. Desktop shared-worker support and an HTTP(S) page are required.

**Performance length is separate from phrase length.** Short supplies about 90 seconds of entries, Long chooses 10–30 minutes, and Infinite continues until stopped. Individual finite voices finish at a shared boundary near their target; their last sounds and room tails finish naturally. Chord blocks last 1–7 seconds and retain their original free timing; the drums use a steady grid within each passage, at 78–104 BPM. After an update, save the score and reopen all windows to use the same version.

## Chords and texture

The original format-23 four-window bell and organ notes, timing, and timbres are preserved. Selected bass entries arrive 1.2 seconds later on contrasting IVmaj9 or vi7 roots, only when every held upper note fits the new chord without a minor-ninth or tritone clash. The single bell keeps its **5 ms attack**, evolving FM envelope, short scale runs, and a hard limit of **four consecutive strikes on the same pitch**. Its dry notes do not overlap; their room tails may linger.

The palette includes major/minor ninths, sixth/ninth chords, and suspended ninths. Each supporting organ note has an independent oscillator bank, envelope, stereo position, high-pass filter, slow flange, partially wet filter movement, and airy reverb send. Attacks vary between **220–400 ms**, followed by the original hold and **450 ms** release. Organ levels stay beneath the bell.

The kick plays quarter notes on all four beats during each drum window at **78–104 BPM**, with a base tempo chosen from the performance seed. Each drum window holds its tempo steady. The third window in each four-window cycle shifts by a seeded 6–9 BPM, upward when the base is 95 BPM or below and downward otherwise; the next window returns to the base tempo. The same seed reproduces the complete sequence of tempos. Its velocity accents repeat [0.58, 0.50, 0.54, 0.50] with ±0.0175 seeded variation, multiplied by the window’s kick gain below. The synthesized 808-style kick sweeps 150→58 Hz in 12 ms, then settles at 48 Hz by 45 ms, through a 360 Hz low-pass (Q 0.5). Its 420 ms envelope has a 1.5 ms attack and a stronger level (0.112 × velocity, about 11 dB above format 31). Harmonics 2–6 have relative gains 0.28, 0.08, 0.20, 0.14, and 0.10 and share the same pitch sweep, filter, and envelope. The 192–288 Hz body helps the kick translate to small speakers while the 48 Hz fundamental retains its weight. The smooth filter keeps the attack muffled instead of adding a bright click. The kick remains below the bell peaks in the reference mix. Closed and open hats share six square oscillators at 205, 304, 370, 523, 541, and 800 Hz, a 10 kHz band-pass (Q 0.65), and a 7 kHz high-pass (Q 0.6), with no noise sample. These are native Web Audio approximations of the 808 sound, not recordings or a component-level emulation. The kit contains only these three voices. Hats retain occasional extra sixteenths and light room coloration. Ghost velocity stays at 0.18–0.28; accented off-beats retain 0.75–0.95 velocity with a 2.2–3× gain boost depending on the window and a 12 kHz low-pass for more metallic presence (10 kHz for ghosts). Closed hats decay over 40–75 ms. Some accents open for 200 ms; a following closed hit chokes them over 12 ms. The kick is dry; hats use a 5% reflection at 29 ms, low-passed at 5.5 kHz. Hats now feed a dotted-eighth ping-pong delay: each echo arrives after 0.75 beat, with a 24% return level, 38% feedback per crossing, stereo positions −0.6/+0.6, and an 8 kHz low-pass on each pass. At 92 BPM the echoes are spaced about 489 ms apart; at 101 BPM they are about 446 ms apart. Eight cascaded repeats reproduce this feedback decay, with a final 25 ms fade. The signal graph has no cycle, keeping repeat timing deterministic across offline renders. The coordinated drum cut silences these echoes too. Neither uses the large bell convolver.

Drum windows now begin exactly on a bass arrival, first eligible after 1:46 in Long/Infinite or 0:14 in Short. Solo performances use a bell arrival when no bass player is available. After a window ends, a seeded 80–120 second silence must pass before the next bass can wake the kit. Most windows last up to 24 complete bars (18 for Short); the spare window allows up to 90 seconds to find its exit. After 45 seconds it prefers a bright bell (brightness ≥0.5) in a bass-free block with at most one slow organ voice. After 75 seconds any bright bell is eligible as a fallback. A 5 ms anti-click ramp cuts the kit and both delay returns on that strike. The bell and organ room tails continue. Finite performances reserve at least 20 seconds after the last drum bar, and Long/Infinite omit a new window if fewer than 45 seconds would fit. All drums share one conductor and output. The independent drum streams never change the bell, organ, or bass sequence.

The four window characters repeat over longer performances. Ghost velocities stay at 0.18–0.28 throughout. Hat density changes through the chance of a sparse two-upbeat bar and an extra pair of sixteenths, rather than changing the grid inside a passage.

| Window | Tempo | Hat accent gain | Sparse-bar chance | Extra-skitter chance | Kick gain |
| --- | --- | --- | --- | --- | --- |
| Opening | Seed base | 2.5× | 20% | 30% | 1.00× |
| Spare | Seed base | 2.2× | 70% | 8% | 0.94× |
| Lift | Base ±6–9 BPM | 3.0× | 10% | 45% | 1.08× |
| Return | Seed base | 2.4× | 50% | 12% | 1.00× |

Accented-hit probabilities are 25%, 16%, 34%, and 18%; open-hat probabilities among accents are 30%, 20%, 38%, and 24%, respectively. Dotted-eighth delay times are calculated from every hit’s window BPM. Previously scheduled echoes keep their timing; the long silent gap clears them before the next tempo begins. Off-beat eighth-note accents stay on the grid. Sixteenth-note ornaments use seeded 56–59% swing, while ghost hits receive at most ±4 ms of timing variation. Open-hat choke follow-ups retain their exact spacing. Coincident hat hits are merged, with the closed choke taking priority. The kick remains exactly on all four quarter-note beats.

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
