# Open Modular

**v0.1.0 · Development release**

*Bell and organ music by Aaron Koppel / Stereo Images.*

**[Open the player](https://stereo-images.github.io/open_modular/)**

One lead bell plays short scale phrases above individually processed organ voices and bass. The consonant four-window arrangement moves through related tonal areas and can be joined by an optional drummer window with intermittent synthesized 808-style kick, closed hi-hat, and open hi-hat. Each drum passage holds one seed-selected tempo. The kick keeps a clear quarter-note pulse with occasional omitted downbeats, while hats respond to the harmony with ghost notes and displaced accents. Rare snare punctuation falls mostly offbeat. Long gaps leave the bell-and-organ ensemble exposed.

Open Modular develops separately from [Open](https://github.com/Stereo-Images/open). The two-track *Open* release was made with the original player. Its music and source repository are unchanged by this experiment.

## Listening

1. Visit the **[Open page](https://stereo-images.github.io/open_modular/)** and click **Open** once for each player window you want.
2. Set each player's overall **Performance length**, and choose the root tone in the window you will start from.
3. Optionally click **Add drummer** for one separate drummer window. Its **Drummer level** slider runs from mute to 100% of the restrained mix.
4. Press **Play once** in a melodic player. All open players in that room start together.
5. Keep that window open: it supplies the audio for the whole ensemble. **Stop** in any player stops the ensemble.

The other windows contribute individual pitched voices without making duplicate audio outputs. They do not need separate Play clicks. Adding a window during playback adds its voice at an upcoming chord boundary. Closing a window other than the audio window removes its voice from future entries; any already scheduled notes and reverb finish. Closing or suspending the audio window stops the ensemble. Press Play in a remaining window to start a new performance; save the score first to keep the previous one.

New windows inherit the **Short or Long setting** of the window that started the performance. The room remembers that choice for later windows until every player is closed. You can still choose different individual lengths while stopped; those choices remain in effect on the next Play. Inheriting a setting does not synchronize end times: a new finite voice starts its own duration when it joins.

Up to eight melodic windows plus one drummer can participate. Up to four upper voices sound together: **one lead bell and up to three organ notes**, with additional windows taking turns. The bell remains above the organ, and the lead moves between windows at chord boundaries while each keeps its stereo position and seeded identity. One window supplies one pitched bell voice; two play bell and organ with automatic bass. Four windows supply the full arrangement. Occasional thinner passages reduce the weight. Bass remains automatic. Percussion requires the separate drummer window; adding it does not replace a pitched voice. It listens for intermittent harmonic entries rather than starting a continuous beat. Close the drummer window to remove its kit and delay tails without stopping the melodic players.

Use the same desktop browser, browser profile, and website for all windows. The root tuning is **110–200 Hz** in 1 Hz steps, default **121 Hz**. Use `?room=name` on the launcher for a separate ensemble. This coordinates windows on one computer, not over a network. Desktop shared-worker support and an HTTP(S) page are required.

**Performance length is separate from phrase length.** Short chooses a seeded 180–240 seconds of entries (3–4 minutes); Long chooses 10–30 minutes. Both finish naturally, followed by the final room decay. Infinite is no longer available for new performances. Individual finite voices finish at a shared boundary near their target; their last sounds and room tails finish naturally. Chord blocks last 1–7 seconds and retain their original free timing; the drums use a steady grid within each passage, at 110–130 BPM. After an update, save the score and reopen all windows to use the same version.

## Chords and texture

Format 38 gives Short and Long different harmonic journeys and restores broader bell colors from the original Open, organized by section. Short moves between home and one neighboring key, then returns; Long visits four tonal centers along the circle of fifths, with more time to develop each one. Major sevenths/ninths, minor sevenths/ninths, sixth/ninths and suspended ninths remain the vocabulary. Common-tone bridge chords connect keys and hold for 12–18 seconds before the next change, subject to section boundaries. Short and Long have separate seeded harmony, melody, timing and voicing streams, so selecting Long no longer stretches the same harmonic sequence.

Selected bass entries still arrive 1.2 seconds late on compatible IVmaj9 or vi7 roots, now relative to the current key. Key bridges hold their support while old room tails decay. Short scale runs and the limit of **four consecutive strikes on the same pitch** remain. Each section holds its own bell color and envelope character; clear strikes, rounded attacks and slow swells change at section boundaries; dry bell notes do not overlap, while their room tails may linger. See [harmonic and bell parameters](docs/harmonic-variation.md) for exact routes and ranges.

The palette includes major/minor ninths, sixth/ninth chords, and suspended ninths. Each supporting organ note has an independent oscillator bank, envelope, stereo position, high-pass filter, slow flange, partially wet filter movement, and airy reverb send. Attacks vary between **180–400 ms**, followed by the original hold and **450 ms** release. Organ levels stay beneath the bell.

## Form and drummer

All new seeds use **format 38**, including Short and Long. Long uses seven sections; Short uses a simpler four-part form. Boundaries vary by ±1 percentage point with the seed and take effect at nearby bell/bass cues, rather than interrupting a phrase arbitrarily.

| Long section | Approximate share | At ten minutes |
| --- | --- | --- |
| Opening | 0–15% | 0:00–1:30 |
| First groove | 15–35% | 1:30–3:30 |
| Open space | 35–45% | 3:30–4:30 |
| Main groove | 45–70% | 4:30–7:00 |
| Recollection | 70–80% | 7:00–8:00 |
| Groove return | 80–92.5% | 8:00–9:15 |
| Coda | 92.5–100% | 9:15–10:00 |

**Short** uses four sections across its seeded 3–4 minute duration. At the 3:30 midpoint example: opening 0:00–0:35, one sustained groove 0:35–2:20, bare bells/organ 2:20–2:55, then a remembered, drum-free coda 2:55–3:30. One extra ghost upbeat appears halfway through its groove; it has no second drum entrance or tempo change. All timings are approximate and followed by the full room decay.

The form uses the longest initial melodic player's target. Short players share the ensemble seed's 180–240 second duration; the number of windows does not bias that choice toward four minutes. Adding/removing the drummer does not restart the form. The pitched sections also work without a drummer.

The opening captures four bell pitches (two in Short) with their supporting voicings. Long recollection, groove return, and coda recall that figure; Short recalls it in its coda with the opening bell color returning in the coda and small touch variations on each strike. Compatible contrasting IVmaj9, vi9, Imaj9, or ii9 roots may support the remembered upper notes; if none fits, the original support remains. Open space and recollection retain at most one organ voice and omit new bass entries. The coda sheds the remaining organ after its recall, leaving the bell and existing room tails. Short reserves its final sixth (about 30–40 seconds) for the two-note recall and thinning accompaniment.

Each seed creates a **four-bar hat motif**. Its defining offbeat accents recur every four bars and return in the later drum passages. Every eight bars, one optional ghost-note edit responds to harmonic color: 35% probability over settled harmony, 70% over other colors. The main passage adds one ghost upbeat after 30% of its span, then raises hat accent gain from 2.5× to 2.9× after 65%. These are separate changes; the kick is not boosted.

The kit stays in **4/4 at 110–130 BPM**. First groove and reprise share the seed's tempo. The main groove shifts by six BPM within that range, after the bare-bell gap. The clock is fixed inside every passage; harmony affects ornament density, never running tempo. Kick beats are normally 1, 2, 3, and 4, with a 25% chance of omitting beat 1 in the final bar of each eight-bar phrase. Hit velocities vary gently around [0.58, 0.50, 0.54, 0.50]. There are no triplets.

Drum entrances prefer a bass arrival and use a bell when no bass is available. The first groove cuts on the bright exposed bell that begins Open space, with a 5 ms anti-click ramp that also clears every delay return. The main passage tapers across its last four bars before stopping at a bell cue. In the Long coda, the kick withdraws first; hats continue for up to eight bars (or 3.5% of the form, whichever is shorter) before leaving the ending to the bells.

**Rare snare accents:** one opportunity in every eight bars, with a 48% chance of a hit. Of those hits, 88% land offbeat (beat offsets 0.5, 1.75, 2.5, or 3.5); 12% land on beat 2 or 4. Velocity is 0.28–0.42 and duration 130–180 ms. The synthesized sound combines seeded noise high-passed at 900 Hz with sine bodies at 180/330 Hz, low-passed together at 4.5 kHz. Its peak envelope is 0.025 × velocity. It has no hat echoes or bell-room send, and follows the shared drummer level. Short pieces may have no snare.

## Drum sound and mix

The muffled kick retains its 150→58 Hz pitch sweep over 12 ms, settling at 48 Hz by 45 ms, through a **360 Hz low-pass** (Q 0.5). Its 420 ms envelope has a 1.5 ms attack and level 0.112 × velocity. Harmonics 2–6 use gains 0.28, 0.08, 0.20, 0.14, and 0.10 to retain low-mid presence on small speakers.

Closed/open hats use six square oscillators at 205, 304, 370, 523, 541, and 800 Hz, a **10 kHz band-pass** (Q 0.65), and **8.5 kHz high-pass** (Q 0.6). Ghosts use velocities 0.18–0.26; signature accents use 0.78–0.92. Closed hats last 50 ms; open hats last 200 ms and choke on the following closed hit over **12 ms**. Straight/lightly swung sixteenths preserve the fixed grid.

Hats retain the 5% reflection at 29 ms, low-passed at 5.5 kHz, plus dotted-eighth ping-pong echoes: **0.75 beat** per crossing, **24%** first return, **38%** retained per repeat, stereo −0.6/+0.6, and an 8 kHz low-pass per pass. Eight acyclic cascaded repeats preserve offline reproducibility. Every repeat follows its window BPM. Kick and snare stay dry.

The shared drum bus keeps gentle saturation (`tanh(1.4x)/1.4`, 2× oversampling) and compression: **−24 dB threshold, 1.5:1 ratio, 12 dB knee, 15 ms attack, 120 ms release**, with a **0.63 output trim** to offset native compressor gain compensation. The bell/organ reverb return high-pass remains **180 Hz**. The separate drummer's 0–100% control scales the complete kit and hat echoes after compression, smoothed over 20 ms; 100% adds no boost to the existing mix.

All synthesis is native Web Audio. Historical scores and recipes retain their original arrangements and processing.

The organ avoids doubled upper pitch classes and semitone clusters and stays beneath the moving melody. Quiet supporting voices may form whole-tone seconds. Reverberation can overlap a new harmony, and FM overtones can produce beating and tension.

Each window keeps its own seeded identity and stereo position. Each section chooses **one bell identity**: two or three weighted FM voices, overtone ratios, filter character, envelope shape and FM curve remain consistent throughout that section. Bigger color changes happen at section boundaries, and the coda returns to the opening instrument. Between strikes, only small touch variations remain: FM depth ±2%, body ±3%, level ±6%, release ±20 ms, detuning ±0.08 Hz and stereo drift ±0.015. Warm near-harmonic bells contrast with rounded and clearer metallic sections. The metallic family receives a 0.9 level trim. When supporting the lead, that window has a subtly individualized organ registration and independent seeded effects. Separate seeded streams govern harmony, melodic motion, percussion, and individual sound parameters.

The melodic bell uses **220–415.30 Hz** over the full organ voicing. Sparse passages open the range down to **165 Hz in Short** and **110 Hz in Long**, drawing on the original Open register. Organ notes stay above **110 Hz** and at least three semitones below the bell. Bass stays centered and can reach approximately **E1 (41.2 Hz)**. Existing room tails are never cut or reset.

The frequency-shaped room retains maximum tail lengths of **25 seconds in the low band**, **18 seconds in the body**, and **8 seconds in the highs**. Restrained sends limit accumulation while preserving the tails themselves. Live playback and exported audio use the same synthesis, panning, envelopes, filtering, and room.

## Keeping a performance

Open **Keep a performance** in any player:

- **Save ensemble score** saves the most recent 30 minutes of played events from all voices, including their timbres, FM and amplitude envelopes, and stereo positions.
- **Generate full performance WAV** composes a complete arrangement from the seeds and length settings present at the most recent join. It begins all those players together, independently of how long you have listened. This is a fresh arrangement, not a recording of live joining and leaving.
- Load a saved JSON score to replay all voices in one window, export it, or save it again. A generated full performance also becomes the loaded score in the exporting window.

Keep the **JSON** to reproduce a performance. An ensemble seed alone does not describe live membership changes. Phrase timing, harmony, texture choices, individual bell gestures, and production use dedicated seeded streams. FM variation does not consume the chord-selection stream.

Full exports produce 16-bit stereo WAV at 44.1 kHz. Long exports cap entries at about 29½ minutes, then retain the full final room tail. Short exports use the same seeded 3–4 minute target as live playback. Historical saved scores remain replayable, including captures originally made with Infinite. Rendering finishes the complete room before removing only final padding below −80 dBFS, retaining two seconds beyond the last above-threshold sample and at least two seconds beyond the dry notes. Interior gaps are never trimmed. Format-25 and newer exports schedule in small batches when the browser supports offline suspension, disconnecting finished voices while keeping one continuous room and modulation clock. Browsers without that API schedule the complete score upfront. The complete audio buffer is still required, so long exports need substantial memory.

New performances use **score format 38**; the project remains **v0.1.0**. Saved formats 1–18 and 22–37 retain their recorded pitches, timing, envelopes, and rendering behavior, including granular passages in saved format-24 scores. Historical chord-block, initial bell-and-organ, format-23 melodic, format-25 phrase, granular, and handoff recipes retain their planners; the latter is documented in [the format-17 notes](docs/handoff-v17.md). The separate solo player retains its generator and sound.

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

New performances use score format 38. The optional drummer follows the structured passages described above, with seeded 110–130 BPM clocks fixed within each passage. Its level is smoothed over 20 ms after the drum compressor, including the hi-hat delay returns. 100% preserves the previous mix; it adds no extra boost. The common audio host still renders every part to keep the ensemble synchronized.

Saved ensemble scores retain drummer participation and level changes as heard. Full-performance WAV generation creates a complete arrangement for the participating group at its current drummer level (or the last group when stopped). Without a drummer, new exports contain only the pitched ensemble. Historical scores retain their original embedded kit.
