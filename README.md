# Open Modular

**v0.1.0 · Development release**

*Generative bell music by Aaron Koppel / Stereo Images.*

**[Open the player](https://stereo-images.github.io/open_modular/)**

Four melodic windows share one warm FM bell family, supported by an automatic bass and an optional drummer window. Luminous chord shapes return with changing touch and resonance, forming a recognizable harmonic refrain inside a continuous ambient-techno flow. The intermittent kit combines a grounded, muffled 808-style kick with displaced closed/open hats, all on one seed-selected master tempo.

Open Modular develops separately from [Open](https://github.com/Stereo-Images/open). The two-track *Open* release was made with the original player. Its music and source repository are unchanged by this experiment.

## Listening

1. Visit the **[Open page](https://stereo-images.github.io/open_modular/)** and click **Open** once for each player window you want.
2. Set each player's overall **Performance length**, and choose the root tone in the window you will start from.
3. Optionally click **Add drummer** for one separate drummer window. Its **Drummer level** slider runs from mute to 100% of the restrained mix.
4. Press **Play once** in a melodic player. All open players in that room start together.
5. Keep that window open: it supplies the audio for the whole ensemble. **Stop** in any player stops the ensemble.

The other windows contribute individual pitched voices without making duplicate audio outputs. They do not need separate Play clicks. Adding a window during playback adds its voice at an upcoming chord boundary. Closing a window other than the audio window removes its voice from future entries; any already scheduled notes and reverb finish. Closing or suspending the audio window stops the ensemble. Press Play in a remaining window to start a new performance; save the score first to keep the previous one.

New windows inherit the **Short or Long setting** of the window that started the performance. The room remembers that choice for later windows until every player is closed. You can still choose different individual lengths while stopped; those choices remain in effect on the next Play. Inheriting a setting does not synchronize end times: a new finite voice starts its own duration when it joins.

Up to eight melodic windows plus one drummer can participate. Up to **four upper bell voices** sound together, with additional windows taking turns. Each keeps its stereo position. Bass remains automatic when there is more than one melodic player; it occupies one low voice. Percussion requires the separate drummer window and does not replace a pitched voice. Close that window to remove its kit and delay tails without stopping the bells.

Use the same desktop browser, browser profile, and website for all windows. The root tuning is **110–200 Hz** in 1 Hz steps, default **121 Hz**. Use `?room=name` on the launcher for a separate ensemble. This coordinates windows on one computer, not over a network. Desktop shared-worker support and an HTTP(S) page are required.

**Performance length is separate from phrase length.** Short chooses a seeded 180–240 seconds of entries (3–4 minutes); Long chooses 10–30 minutes. Both finish naturally, followed by the final room decay. Infinite is no longer available for new performances. Individual finite voices finish at a shared boundary near their target; their last sounds and room tails finish naturally. The underlying bell blocks retain their free timing; a conflicting pitch waits for its predecessor to fade. The drums retain one continuous 86–96 BPM clock for the entire piece, including silent gaps. After an update, save the score and reopen all windows to use the same version.

## Harmony and recognizable returns

New performances use **score format 40**. The consonant chord vocabulary and related-key routes come from the four-window format-38 arrangement: major sevenths/ninths, minor sevenths/ninths, sixth/ninth chords and suspended ninths. Short visits home and a neighboring key; Long develops four related tonal centers before returning home.

Within a tonal chapter, a two-harmony cell is stated and repeated with fresh bell gestures, then the existing progression advances. Open voicings have a seeded **12–24 second hold target**; a compatible bass pivot can reframe the ringing upper notes. Recollection and coda bring back the opening voicings. Addition and subtraction support these harmonic returns; they are not the principal form.

All four upper voices use the same synthesis family. Metallic FM appears only in the attack and stops within **180 ms**. Sustained modulation uses harmonic ratios at low depth. Strikes, occasional swells, warmth, decay and small stereo movements vary from note to note. The bass stays clean, low and centered.

Only one pitched generation can sound below **220 Hz**. Upper fundamentals stay above **240 Hz**, with distinct pitch classes and open spacing. New pitches are checked against every audible dry voice and room tail. Incompatible tails fade in **1.5–2.2 seconds**, including their wet returns, before the new pitch enters. Compatible tails keep ringing in the existing **25/18/8-second** low/body/high spectral room.

See the [complete parameter audit and bass pivot table](docs/dub-refinements.md). [Format-38 notes](docs/harmonic-variation.md) describe the preceding arrangement, which remains replayable.

## Form and drummer

The existing duration settings and macro form are retained. Boundaries vary by ±1 percentage point with the seed and follow nearby musical cues.

| Duration | Form |
| --- | --- |
| Short, 3–4 minutes | Opening 0–16.7%; groove 16.7–66.7%; open space 66.7–83.3%; remembered coda 83.3–100% |
| Long, 10–30 minutes | Opening 0–15%; first groove 15–35%; space 35–45%; main groove 45–70%; recollection 70–80%; groove return 80–92.5%; coda 92.5–100% |

The form uses the longest initial melodic player's target. Short players share the ensemble seed's duration; adding or removing the drummer does not restart the form. The same harmonic returns work without percussion. Room decays follow the final entries.

The separate drummer uses **one master tempo, 86–96 BPM**, throughout a performance. Windows last **45–90 seconds**, separated by at least a minute of bare space. Entrances prefer bass arrivals and otherwise follow a bell. Alternating windows cut on a bright exposed bell or taper over their last two bars. Every return, kick and hat delay remains on the original clock.

The kick normally marks every quarter note, with **±10% velocity variation**. Settled harmony occasionally uses half-time spacing. Hats separate whispered ghosts from offbeat accents, with brief 16th/triplet skitters and 1–2 beat rests. Minor and suspended colors invite more activity; the tempo never changes. New performances use kick and closed/open hats; older scores retain their rare snare parts.

## Sound and mix

The kick uses a pitch-swept sine through a **120–160 Hz low-pass**. Metallic hats use six square oscillators plus quiet seeded noise, a 10 kHz band-pass and an **8.5 kHz high-pass**. Open hats last 200 ms and are choked by closed hats in **12 ms**, after which their sources stop.

Hats bypass the bell convolver. They retain a **5%** tight reflection and the existing dotted-eighth ping-pong delay: 0.75 beat per crossing, 24% first return, 38% retention, eight bounded repeats. The kit's existing gentle saturation, 1.5:1 compression and output trim remain. The drummer level controls the complete kit and its echoes after processing, with a 20 ms smoothing ramp. The master retains headroom and has no added limiter.

New performances add slow, seeded filter movement. A gentle low-pass **strictly after each bell convolver** combines a **0.015–0.035 Hz** drift (about 29–67 seconds) with the drum passages. The room opens toward a brighter baseline while the beat runs and darkens after its actual cut or ending, including mute and drummer-window closure. Opening and closing use **12- and 18-second time constants**; existing tails continue. The combined cutoff stays within **1.6–4.5 kHz**, with a subtle ±250 Hz drift around the moving baseline.

Each bell samples a separate **60–180 second** brightness wave and the current drum-linked room contour at its onset. Its resulting **950–4200 Hz** cutoff then stays fixed through the note; the bass retains its previous filtering. Dry hats sample a **40–80 second** wave that moves their 10 kHz band-pass center by a seeded **±8–10%**. These waves run independently of BPM and keep their phase through silent passages. The two moving low-passes use Web Audio Q **−3.1 dB** to avoid resonant emphasis; the hat band-pass uses **Q 0.65**.

Motion is saved with the score, including its original clock and room brightness, so replay and WAV export reproduce it. Saved format-39 scores keep their fixed filters. The public version remains **v0.1.0**.

All synthesis is native Web Audio. Live playback, score replay and offline export use the same serialized sound parameters, envelopes, filtering, panning and room. Musical events use the audio clock; worker timers only replenish the lookahead queue.

## Keeping a performance

Open **Keep a performance** in any player:

- **Save ensemble score** saves the most recent 30 minutes of played events from all voices, including their timbres, FM and amplitude envelopes, and stereo positions.
- **Generate full performance WAV** composes a complete arrangement from the seeds and length settings present at the most recent join. It begins all those players together, independently of how long you have listened. This is a fresh arrangement, not a recording of live joining and leaving.
- Load a saved JSON score to replay all voices in one window, export it, or save it again. A generated full performance also becomes the loaded score in the exporting window.

Keep the **JSON** to reproduce a performance. An ensemble seed alone does not describe live membership changes. Phrase timing, harmony, texture choices, individual bell gestures, and production use dedicated seeded streams. FM variation does not consume the chord-selection stream.

Full exports produce 16-bit stereo WAV at 44.1 kHz. Long exports cap entries at about 29½ minutes, then retain the full final room tail. Short exports use the same seeded 3–4 minute target as live playback. Historical saved scores remain replayable, including captures originally made with Infinite. Rendering finishes the complete room before removing only final padding below −80 dBFS, retaining two seconds beyond the last above-threshold sample and at least two seconds beyond the dry notes. Interior gaps are never trimmed. Format-25 and newer exports schedule in small batches when the browser supports offline suspension, disconnecting finished voices while keeping the same room impulse and continuous modulation clocks. Browsers without that API schedule the complete score upfront. The complete audio buffer is still required, so long exports need substantial memory. Formats 39–40 also render independently controllable wet returns for the pitched voices; exports can take longer than playback on slower machines. Format 40 schedules ten seconds ahead in five-second batches and releases completed convolvers’ native impulse state to reduce peak memory.

New performances use **score format 40**; the project remains **v0.1.0**. Saved formats 1–18 and 22–39 retain their recorded pitches, timing, envelopes, and rendering behavior, including granular passages in saved format-24 scores. Historical chord-block, initial bell-and-organ, format-23 melodic, format-25 phrase, granular, and handoff recipes retain their planners; the latter is documented in [the format-17 notes](docs/handoff-v17.md). The separate solo player retains its generator and sound.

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

New performances use score format 40. The optional drummer follows the passages described above, with one seeded 86–96 BPM clock for the entire piece. Its level is smoothed over 20 ms after the drum compressor, including the hi-hat delay returns. 100% preserves the previous mix; it adds no extra boost. The common audio host still renders every part to keep the ensemble synchronized.

Saved ensemble scores retain drummer participation and level changes as heard. Full-performance WAV generation creates a complete arrangement for the participating group at its current drummer level (or the last group when stopped). Without a drummer, new exports contain only the pitched ensemble. Historical scores retain their original embedded kit.
