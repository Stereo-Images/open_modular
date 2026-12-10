# Experimental luminous arrangement

This branch runs score format 27 with held upper bells, delayed compatible bass, and native procedural percussion. See [the parameter table and harmonic pivot rules](docs/luminous-percussion.md). The description below documents the previous format-26 arrangement, retained for saved scores.

# Open Modular

**v0.1.0 · Development release**

*Bell and organ music by Aaron Koppel / Stereo Images.*

**[Open the player](https://stereo-images.github.io/open_modular/)**

One lead bell plays short scale phrases above individually processed organ voices and bass. An opening figure returns over different harmonies, runs lead into longer breaths, and held organ tones give each harmony time to settle. Occasional metallic strikes and delayed bass entries change the color; thinner passages leave space, and a quiet closing figure recalls the beginning.

Open Modular develops separately from [Open](https://github.com/Stereo-Images/open). The two-track *Open* release was made with the original player. Its music and source repository are unchanged by this experiment.

## Listening

1. Visit the **[Open page](https://stereo-images.github.io/open_modular/)** and click **Open** once for each player window you want.
2. Set each player's overall **Performance length**, and choose the root tone in the window you will start from.
3. Press **Play once** in any player. All open players in that room start together.
4. Keep that window open: it supplies the audio for the whole ensemble. **Stop** in any player stops the ensemble.

The other windows contribute individual pitched voices without making duplicate audio outputs. They do not need separate Play clicks. Adding a window during playback adds its voice at an upcoming phrase note when there is room, or at the next section boundary. Closing a window other than the audio window removes its voice from future entries; any already scheduled notes and reverb finish. Closing or suspending the audio window stops the ensemble. Press Play in a remaining window to start a new performance; save the score first to keep the previous one.

New windows inherit the **Short, Long, or Infinite setting** of the window that started the performance. The room remembers that choice for later windows until every player is closed. You can still choose different individual lengths while stopped; those choices remain in effect on the next Play. Inheriting a setting does not synchronize end times: a new finite voice starts its own duration when it joins.

Up to eight windows can participate. Up to four upper voices sound together: **one lead bell and up to three organ notes**, with additional windows taking turns. The bell remains above the organ, and the lead moves between windows at section boundaries while each keeps its stereo position and seeded identity. One window plays bell alone; two play bell and organ with automatic bass. Four windows supply the full arrangement. Occasional thinner passages reduce the weight. Bass needs no extra window.

Use the same desktop browser, browser profile, and website for all windows. The root tuning is **110–200 Hz** in 1 Hz steps, default **121 Hz**. Use `?room=name` on the launcher for a separate ensemble. This coordinates windows on one computer, not over a network. Desktop shared-worker support and an HTTP(S) page are required.

**Performance length is separate from phrase length.** Short supplies about 90 seconds of entries, Long chooses 10–30 minutes, and Infinite continues until stopped. Individual finite voices finish at a shared boundary near their target; their last sounds and room tails finish naturally. Phrases vary in timing; a harmony can continue through two phrases, with sections lasting up to about 38 seconds. After an update, save the score and reopen all windows to use the same version.

## Chords and texture

The single bell keeps its **5 ms attack** and evolving FM envelope. Phrase contours shape its level, with occasional brighter, stronger strikes spaced apart. Those strikes open the filter and deepen the FM transient, bringing forward metallic overtones without adding a click. Only one dry bell sounds at a time; its earlier reverb may linger.

The melody follows the root's major scale in short, seeded phrases, with mostly stepwise rises and falls and occasional skips. Brief repeated notes remain possible, with a hard limit of **four consecutive strikes on the same pitch**, even when another window takes the lead. A four-note opening figure returns roughly every one to two minutes over another harmonic setting. Runs gather momentum and leave a longer breath afterward. The final section recalls that opening figure with one supporting organ voice and a softer bass. Thinning passages remain sparse; ordinary Play does not add granular interludes.

Each supporting organ note has its own oscillator bank, envelope, stereo position, high-pass filter, slow flange, partially wet filter movement, and airy reverb send. Attacks vary reproducibly between **220–400 ms**, after the bell's transient, with **450 ms** releases. Common tones can sustain continuously through several bell strikes or both phrases of a harmonic span. Small, slow amplitude swells keep long holds moving. Organ levels remain restrained beneath the bell; full textures use the earlier 0.010–0.012 voice level.

Harmony uses a steady **90 BPM, 4/4** framework, with each chord occupying a whole number of bars. Bell phrases keep flexible timing above it. Ordinary phrases can change harmony partway through; selected longer spans hold one harmony through two related phrases. Sparse passages and the final recall keep their space.

The earlier palette of major/minor ninths, sixth/ninth chords, and suspended ninths is retained. Voicings explicitly favor the third and seventh (or the sixth/suspension that defines the chord) along with its extension, counting a defining note in the bell when present. Common tones remain where they support that richer voicing. The supporting organ returns to its earlier level. Bass normally states the chord root at the change; returning figures delay it by one beat, with occasional alternative bass notes changing the upper chord's meaning.

The organ avoids doubled upper pitch classes and semitone clusters and stays beneath the moving melody. Quiet supporting voices may form whole-tone seconds. Reverberation can overlap a new harmony, and FM overtones can produce beating and tension.

Each window keeps its own seeded identity and stereo position, with gentle drift. Its bell retains an overtone ratio, filter range relative to pitch, and partial balance. **FM curves and depth, envelope body and release, level, carrier detuning, and stereo movement vary between strikes**; attack remains fixed at 5 ms. The bell’s four-point FM envelope also moves within the held note. When supporting the lead, that window has a subtly individualized organ registration and independent seeded effects. Separate seeded streams govern form, melodic motion, accents, and individual sound parameters.

The melodic bell stays within **220–415.30 Hz**, leaving room for the organ below it. Organ notes stay above **110 Hz** and at least three semitones below the bell. Bass stays centered and can reach approximately **E1 (41.2 Hz)**. Existing room tails are never cut or reset.

The frequency-shaped room retains maximum tail lengths of **25 seconds in the low band**, **18 seconds in the body**, and **8 seconds in the highs**. Restrained sends limit accumulation while preserving the tails themselves. Live playback and exported audio use the same synthesis, panning, envelopes, filtering, and room.

## Keeping a performance

Open **Keep a performance** in any player:

- **Save ensemble score** saves the most recent 30 minutes of played events from all voices, including their timbres, FM and amplitude envelopes, and stereo positions.
- **Generate full performance WAV** composes a complete arrangement from the seeds and length settings present at the most recent join. It begins all those players together, independently of how long you have listened. This is a fresh arrangement, not a recording of live joining and leaving.
- Load a saved JSON score to replay all voices in one window, export it, or save it again. A generated full performance also becomes the loaded score in the exporting window.

Keep the **JSON** to reproduce a performance. An ensemble seed alone does not describe live membership changes. Phrase timing, harmony, texture choices, individual bell gestures, and production use dedicated seeded streams. FM variation does not consume the chord-selection stream.

Full exports produce 16-bit stereo WAV at 44.1 kHz. Infinite export generates about 29½ minutes of entries, then the full final room tail, for roughly 30 minutes total. Long targets exceeding that entry limit are capped for export. Rendering finishes the complete room before removing only final padding below −80 dBFS, retaining two seconds beyond the last above-threshold sample and at least two seconds beyond the dry notes. Interior gaps are never trimmed. Format-25 and newer exports schedule in small batches when the browser supports offline suspension, disconnecting finished voices while keeping one continuous room and modulation clock. Browsers without that API schedule the complete score upfront. The complete audio buffer is still required, so long exports need substantial memory.

New performances use **score format 26**; the project remains **v0.1.0**. Saved formats 1–18, 22, 23, 24, and 25 retain their recorded pitches, timing, envelopes, and rendering behavior, including granular passages in saved format-24 scores. Historical chord-block, initial bell-and-organ, format-23 melodic, format-25 phrase, granular, and handoff recipes retain their planners; the latter is documented in [the format-17 notes](docs/handoff-v17.md). The separate solo player retains its generator and sound.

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

Format 26 restores fuller voicings and more harmonic movement to the phrase-memory arrangement from `fedf856`, on whole 4/4 bars. Recurring figures, directed timing, and a remembered close remain. Formats 18, 22, 23, 24, and 25 retain their historical planners and rendering behavior for saved scores and export recipes. Earlier experimental formats 19–21 require their corresponding Git revision. The original Open repository remains unchanged.
