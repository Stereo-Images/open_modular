# Open Modular

**v0.1.0 · Development release**

*Bell chords by Aaron Koppel / Stereo Images.*

**[Open the player](https://stereo-images.github.io/open_modular/)**

An ensemble of distinct bells plays in shared chord blocks. Each block has a clear beginning, then its FM textures blend and move before the next voicing or harmony arrives. Blocks last **1–7 seconds**. Most last 3–6 seconds; brief variations and longer arrivals give the sequence an uneven, breathing pulse.

Open Modular develops separately from [Open](https://github.com/Stereo-Images/open). The two-track *Open* release was made with the original player. Its music and source repository are unchanged by this experiment.

## Listening

1. Visit the **[Open page](https://stereo-images.github.io/open_modular/)** and click **Open** once for each player window you want.
2. Set each player's overall **Performance length**, and choose the root tone in the window you will start from.
3. Press **Play once** in any player. All open players in that room start together.
4. Keep that window open: it supplies the audio for the whole ensemble. **Stop** in any player stops the ensemble.

The other windows contribute individual bell voices without making duplicate audio outputs. They do not need separate Play clicks. Adding a window during playback adds its voice at a later chord boundary. Closing a window other than the audio window removes its voice from future blocks; any already scheduled notes and reverb finish. Closing or suspending the audio window stops the ensemble. Press Play in a remaining window to start a new performance; save the score first to keep the previous one.

Up to eight windows can participate. Up to four bells play in a block, with additional windows taking turns. Occasional two-bell passages reduce the weight. Two or more bells also receive automatic bass and occasional quiet organ; neither needs an extra window. The landing page remains available to open more players, with a link fallback if pop-ups are blocked.

Use the same desktop browser, browser profile, and website for all windows. The root tuning is **110–200 Hz** in 1 Hz steps, default **121 Hz**. Use `?room=name` on the launcher for a separate ensemble. This coordinates windows on one computer, not over a network. Desktop shared-worker support and an HTTP(S) page are required.

**Performance length is separate from chord duration.** Short supplies about 90 seconds of chord entries, Long chooses 10–30 minutes, and Infinite continues until stopped. Individual finite voices finish at a shared boundary near their target; their last sounds and room tails finish naturally. Every chord block is still between one and seven seconds. After an update, save the score and reopen all windows to use the same version.

## Chords and texture

Struck bells have a **1.5 ms attack**, followed by a brief bright edge that settles into the body in about **24 ms**. The bell’s own FM overtones are emphasized for 28 ms, and its filter returns from 5.2 kHz to its individual tone within 35 ms. This makes the strike more audible without adding another instrument. There is **no separate click or metronome sound**. In occasional blocks of at least four seconds, one voice swells in behind the struck voices; the highest voice still articulates the boundary. A swell starts inside the same planned block and reaches its peak before that block ends.

About 70% of eligible chord changes unfold over **0.5–2 seconds**, while the other 30% enter together: bass first, bass last, or a common bell’s existing reverberant ring continuing while the other bells enter. The common ring is not retriggered or artificially extended. One- and two-second blocks, the opening, and exposed chromatic resolutions stay synchronized. Delayed notes finish at the original block boundary, leaving their room tails intact. Entrance timing has its own seeded stream and is identical in live playback, score replay, and full export.

After the onset, the bells retain a sustained body and release smoothly into the next boundary. The dry notes end at that boundary; convolution tails continue independently. The new planner replaces independent rests, tail handoffs, and asynchronously arriving bass with collective entrances. It does not cut or reset the room at chord changes.

Harmony develops in short phrases with a home, a departure, and a return or an open ending. A seeded four-note upper gesture recurs over different harmonies: for example, E–F–E–D or G–A–G–F when described in C. These examples transpose with the root tuning. A harmony can occupy several blocks, allowing inner revoicings and FM changes without a new chord at every attack. Arrivals tend toward 5–7-second blocks; other revoicings can be as short as one second. Finite performances move back toward home for their final blocks.

Bass sometimes holds a pedal while the upper harmony changes, and sometimes follows a descending line through inversions. For example, Cmaj9 → Fmaj9/C → Dm9/C changes the upper harmony before the bass moves away. The highest bell keeps the recurring contour where the register allows it; an inner extension may be omitted to make room. Upper bells retain distinct pitch classes and avoid close seconds and cramped tritones. A bare fifth can double the bass; richer voicings generally leave its pitch class to the bass instrument.

Bare fifths, triads, and a suspension resolving into a triad provide contrast with the major/minor ninths and sixth/ninth chords. Occasional two-bell passages and rotating players keep the texture variable. A rare borrowed minor subdominant follows a prepared path, such as Fmaj7 → Fm6 → Cmaj9. These phrases cannot be chosen consecutively and their starts are at least 90 seconds apart. Preparing and borrowed blocks send less new sound into the room, and organ support stays out of that passage. Existing reverb tails are never cut. Where the register cannot fit every note, the minor third is retained and an extension is omitted. Faint old harmony and FM overtones can still create audible tension.

Each window keeps its own seeded bell identity: overtone ratio, modulation depth, filter range, carrier spread, and partial balance. Each strike additionally stores an **evolving FM envelope**, including the short initial brightness peak for struck bells. Its overtones can soften, bloom again, or shift emphasis while the note and chord remain held. These changes do not retrigger the amplitude envelope or change the fundamental. Small differences between voices let their textures combine in different ways within a synchronized chord.

Each bell window has a distinct stereo position, with gentle drift around it. The positions survive revoicing and rotation. A single player is centered. Bass remains centered; occasional organ support is quiet and generally an octave below the bells. Bells occupy **110–415.30 Hz**. Bass can reach approximately **E1 (41.2 Hz)** and favors the low register.

The organ retains its slow flange, partially wet filter movement, and airy reverb send. Its amplitude now follows the selected chord block instead of holding an obsolete harmony across later blocks. Gentle high-pass filters remain on the instruments and mix.

The frequency-shaped room retains maximum tail lengths of **25 seconds in the low band**, **18 seconds in the body**, and **8 seconds in the highs**. New blocks feed less signal into this room, especially during short blocks, to limit accumulation while preserving the tails themselves. Live playback and exported audio use the same synthesis, panning, envelopes, filtering, and room.

## Keeping a performance

Open **Keep a performance** in any player:

- **Save ensemble score** saves the most recent 30 minutes of played events from all voices, including their timbres, FM and amplitude envelopes, and stereo positions.
- **Generate full performance WAV** composes a complete arrangement from the seeds and length settings present at the most recent join. It begins all those players together, independently of how long you have listened. This is a fresh arrangement, not a recording of live joining and leaving.
- Load a saved JSON score to replay all voices in one window, export it, or save it again. A generated full performance also becomes the loaded score in the exporting window.

Keep the **JSON** to reproduce a performance. An ensemble seed alone does not describe live membership changes. Phrase selection, upper melodic identity, voicing, chord timing, texture choices, individual bell gestures, and production use dedicated seeded streams. FM variation does not consume the chord-selection stream.

Full exports produce 16-bit stereo WAV at 44.1 kHz. Infinite export generates about 29½ minutes of chord entries, then the full final room tail, for roughly 30 minutes total. Long targets exceeding that entry limit are capped for export. Rendering finishes the complete room before removing only final padding below −80 dBFS, retaining two seconds beyond the last above-threshold sample and at least two seconds beyond the dry notes. Interior gaps are never trimmed. Long exports require substantial memory.

New performances use **score format 20**; the project remains **v0.1.0**. Saved formats 1–19 retain their recorded pitches, timing, envelopes, and rendering behavior. The previous block and handoff planners remain available internally for their historical recipes; its design is documented in [the format-17 notes](docs/handoff-v17.md). The separate solo player retains its generator and sound.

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
