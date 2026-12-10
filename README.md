# Open Modular

**v0.1.0 · Development release**

*Bell and organ music by Aaron Koppel / Stereo Images.*

**[Open the player](https://stereo-images.github.io/open_modular/)**

One lead bell plays a gently moving scale melody above individually processed organ voices and bass. They share chord blocks lasting **1–7 seconds**, with a clear bell onset and a softer organ bloom. Occasionally the ensemble recedes into a brief, irregular cloud of fragments from its recent bell melody.

Open Modular develops separately from [Open](https://github.com/Stereo-Images/open). The two-track *Open* release was made with the original player. Its music and source repository are unchanged by this experiment.

## Listening

1. Visit the **[Open page](https://stereo-images.github.io/open_modular/)** and click **Open** once for each player window you want.
2. Set each player's overall **Performance length**, and choose the root tone in the window you will start from.
3. Press **Play once** in any player. All open players in that room start together.
4. Keep that window open: it supplies the audio for the whole ensemble. **Stop** in any player stops the ensemble.

The other windows contribute individual pitched voices without making duplicate audio outputs. They do not need separate Play clicks. Adding a window during playback adds its voice at a later chord boundary. Closing a window other than the audio window removes its voice from future blocks; any already scheduled notes and reverb finish. Closing or suspending the audio window stops the ensemble. Press Play in a remaining window to start a new performance; save the score first to keep the previous one.

New windows inherit the **Short, Long, or Infinite setting** of the window that started the performance. The room remembers that choice for later windows until every player is closed. You can still choose different individual lengths while stopped; those choices remain in effect on the next Play. Inheriting a setting does not synchronize end times: a new finite voice starts its own duration when it joins.

Up to eight windows can participate. Up to four upper voices play in a block: **one lead bell and up to three organ notes**, with additional windows taking turns. The highest selected voice is the bell, so the lead can move between windows while each keeps its stereo position and seeded identity. One window plays bell alone; two play bell and organ with automatic bass. Four windows supply the full arrangement. Occasional thinner passages reduce the weight. Bass needs no extra window.

Use the same desktop browser, browser profile, and website for all windows. The root tuning is **110–200 Hz** in 1 Hz steps, default **121 Hz**. Use `?room=name` on the launcher for a separate ensemble. This coordinates windows on one computer, not over a network. Desktop shared-worker support and an HTTP(S) page are required.

**Performance length is separate from chord duration.** Short supplies about 90 seconds of entries, Long chooses 10–30 minutes, and Infinite continues until stopped. Individual finite voices finish at a shared boundary near their target; their last sounds and room tails finish naturally. Ordinary chord blocks last one to seven seconds; an occasional granular passage and its surrounding space occupy about twelve seconds. After an update, save the score and reopen all windows to use the same version.

## Chords and texture

The single bell keeps the restored **5 ms attack** and evolving FM envelope. Its level is **2 dB lower** than the initial bell-and-organ arrangement. There is no added digital click or independent metronome. Outside granular passages, only one dry bell voice sounds at a time; its earlier reverb may still linger.

The regular bell melody follows the root's major scale in short, seeded phrases: mostly stepwise rises and falls, occasional skips, and gentle turns toward chord tones. Brief repeated notes remain possible, with a hard limit of **four consecutive ordinary strikes on the same pitch**, even when another window takes the lead. Its melodic random stream is independent of chord timing and timbre.

With two or more windows, **some thinning passages remain sparse and some become granular**. A granular passage samples the last five actual bell gestures, following their broad melodic order while scattering overlapping fragments, reversed grains, octave shifts, small pitch bends, and distortion across stereo space. The cloud lasts about **8½ seconds**, with space before and after it, and the organ and regular bell pause while it unfolds. Grain pitches can extend beyond the regular bell's register.

An eligible thinning passage has a **40% chance** of becoming granular. After an appearance, at least **two ordinary thinning passages** and **120–180 seconds** must pass before another can be chosen. A passage also needs enough time to finish before any participating voice's duration ends. There is no guaranteed granular appearance in a Short performance. The choices and grain details are seeded, and saved scores include the source bells needed to reproduce the texture even when those earlier notes are outside the capture window.

Each supporting organ note has its own oscillator bank, envelope, stereo position, high-pass filter, slow flange, partially wet filter movement, and airy reverb send. Attacks vary reproducibly between **180–400 ms**. Organ notes sustain through the block and release for **450 ms** across the next boundary, allowing common tones to blend smoothly. This is a soft overlap of separately rendered notes, not a rewritten or extended previously scheduled oscillator. Organ voices stay quieter than the lead bell. Modulation depth, detuning, high-frequency emphasis, and air are restrained to keep the harmony clear.

A harmony normally occupies two or three blocks. The palette includes major/minor ninths, sixth/ninth chords, and suspended ninths. The organ revoices beneath the moving bell, favoring small moves and avoiding doubled upper pitch classes and semitone clusters. Organ notes omit the bass root; the bell can visit the tonic and other scale tones. Quiet organ voices may form whole-tone seconds, with wider spacing preferred where available. Faint reverberation can overlap a new harmony, and the FM overtones can still produce beating and tension.

Each window keeps its own seeded identity and stereo position, with gentle drift. Its bell retains an overtone ratio, filter range relative to pitch, and partial balance. FM depth, carrier detuning, envelope body and release, level, and stereo drift vary between strikes; attack remains fixed at 5 ms. The bell’s four-point FM envelope also moves within the held note. When supporting the lead, that window has a subtly individualized organ registration and independent seeded effects. These orchestration choices do not consume the chord-selection stream.

The melodic bell stays within **220–415.30 Hz**, leaving room for the organ below it. Organ notes stay above **110 Hz** and at least three semitones below the bell. Bass stays centered and can reach approximately **E1 (41.2 Hz)**. The previous additional organ chord is replaced by these individual supporting voices. Existing room tails are never cut or reset.

The frequency-shaped room retains maximum tail lengths of **25 seconds in the low band**, **18 seconds in the body**, and **8 seconds in the highs**. New blocks feed less signal into this room, especially during short blocks, to limit accumulation while preserving the tails themselves. Live playback and exported audio use the same synthesis, panning, envelopes, filtering, and room.

## Keeping a performance

Open **Keep a performance** in any player:

- **Save ensemble score** saves the most recent 30 minutes of played events from all voices, including their timbres, FM and amplitude envelopes, and stereo positions.
- **Generate full performance WAV** composes a complete arrangement from the seeds and length settings present at the most recent join. It begins all those players together, independently of how long you have listened. This is a fresh arrangement, not a recording of live joining and leaving.
- Load a saved JSON score to replay all voices in one window, export it, or save it again. A generated full performance also becomes the loaded score in the exporting window.

Keep the **JSON** to reproduce a performance. An ensemble seed alone does not describe live membership changes. Chord timing, harmony, texture choices, individual bell gestures, and production use dedicated seeded streams. FM variation does not consume the chord-selection stream.

Full exports produce 16-bit stereo WAV at 44.1 kHz. Infinite export generates about 29½ minutes of chord entries, then the full final room tail, for roughly 30 minutes total. Long targets exceeding that entry limit are capped for export. Rendering finishes the complete room before removing only final padding below −80 dBFS, retaining two seconds beyond the last above-threshold sample and at least two seconds beyond the dry notes. Interior gaps are never trimmed. Long exports require substantial memory.

New performances use **score format 24**; the project remains **v0.1.0**. Saved formats 1–18, 22, and 23 retain their recorded pitches, timing, envelopes, and rendering behavior. Historical chord-block, initial bell-and-organ, melodic, and handoff recipes retain their planners; the latter is documented in [the format-17 notes](docs/handoff-v17.md). The separate solo player retains its generator and sound.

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

## December 9 foundation

This arrangement uses the synchronized chord progression and timing from `1c27f1b`, restored in `04583d1`, with a melodic lead, supporting organ voicings, and occasional granular returns. The original format-18, format-22, and format-23 planners remain available for historical export recipes. The earlier phrase, staggered, pentatonic, and digital-click experiments are not active; their formats 19–21 require the corresponding Git revision. The original Open repository remains unchanged.
