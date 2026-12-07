# Open Modular

*An ensemble of independent bell voices by Aaron Koppel / Stereo Images.*

**[Open](https://stereo-images.github.io/open_modular/)**

Each player window is a voice with its own steady pulse. A voice holds a pitch until its strikes meet another voice's strikes, when the participating voices can move to new notes together. Bells strike, swell, and fade at different speeds while sharing a harmonic context.

Open Modular is a separate project from [Open](https://github.com/Stereo-Images/open). The two-track *Open* EP was made with the original Open player, not this modular instrument.

## Listening

1. Visit the **[Open page](https://stereo-images.github.io/open_modular/)** and click **Open** to launch a player in a new window.
2. Choose a root tone and length, then press **Play** in that player.
3. Click **Open** again on the landing page to add another player, or use **Add a window** inside a player. Each new player stays silent until you press its **Play** button.
4. Stop or close individual players whenever you like; the others continue.

One player works on its own, repeating its held note with changing timbres and envelopes. Start two or three players to hear their pitches interact. Up to eight voices can play together. Every click opens a fresh player; the landing page stays available. If a pop-up is blocked, it offers a link to open a player in a new tab.

Use the same desktop browser, browser profile, and website for all players. The first active voice sets the root tuning for its ensemble, from 110 to 200 Hz. Short seeks an ending after about a minute; Long chooses a target between 10 and 30 minutes; Infinite continues until stopped. Each voice finishes independently, allowing its envelope and reverb to fade.

For separate ensembles, add `?room=name` to the Open page URL. The launcher, **Add a window**, and the player's **Open page** link preserve that room. This coordinates windows locally on one computer; it is not a networked performance between computers. Desktop shared-worker support and HTTP(S) are required. Mobile background playback is not supported.

## Sound and harmony

Every strike has an equal chance of one of three amplitude shapes. All FM partials in a bell share its envelope.

| Shape | Attack | Decay after the peak |
| --- | --- | --- |
| Original bell | 10 ms | Original long decay |
| Swell with quick fade | Uniformly 250–1,000 ms | Independently uniform 50–1,000 ms |
| Swell with long fade | Uniformly 250–1,000 ms | Fades through the original note duration |

Original note durations run from 9 to just under 28 seconds, with a 25-second planning window for ending notes. There is no separate sustain or release stage. Quick fades reach silence smoothly over their final 5 ms. The ten-second convolution reverb continues after a bell stops.

Each voice chooses a fixed tempo between about 4 and 20 BPM. Pitches can change when two or more established voices have planned strikes within 120 ms of one another. Their clocks never adjust to force a meeting. The same pair must drift apart before it can trigger another encounter, and accepted changes are at least 20 seconds apart. Other voices keep their held notes.

The shared harmony favors common tones and small melodic moves, with major and minor triads, seventh chords, and occasional key changes. New voicings account for held notes and prominent decays. A centered bass layer can enter at a meeting when it fits the other voices. Stereo positions, brightness, and levels adapt to the ensemble.

Slow attacks do not trigger a second pitch change at their peaks. Long swells rejoin the original amplitude curve halfway through each note and remain at or below it afterward, keeping the harmonic overlap checks valid. Quick fades end within the same protected window. The planner conservatively retains the original duration windows for all shapes.

## Keeping a performance

Open **Keep a performance** in any player to save an ensemble score (`.json`) or export a 16-bit stereo WAV at 44.1 kHz. A score captures all voices' planned events from the most recent 30 minutes, through the time of the request. Load a saved score to replay or export the ensemble in one player.

Keep the JSON to reproduce a performance. An ensemble seed alone cannot capture when players joined or left. Version-5 scores retain each strike's timing, pitch, stereo trajectory, brightness, and envelope; earlier version-1 through version-4 scores keep their original rendering rules.

Envelope choices use a dedicated random stream derived from each event seed, leaving the musical and FM streams unchanged. Live playback, score replay, and export share the envelope renderer. A WAV includes the planned notes and full reverb tails; browser stalls, abrupt window closures, and each live window's independently moving room filters may make the live mix differ. Long exports require substantial memory.

## Running locally

```sh
git clone https://github.com/Stereo-Images/open_modular.git
cd open_modular
node tests/serve.cjs
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/) for the launcher. Opening the HTML directly as a file is insufficient.

The instrument uses the Web Audio API and has no runtime dependencies. For development checks:

```sh
npm ci --ignore-scripts
npm test
npx playwright install --with-deps --only-shell chromium firefox webkit
npm run test:browser
```

See [the testing notes](tests/README.md) for coverage and rendering tolerances.

## Origins and license

The starting point was the November 6, 2026 modular revision of Open, [b6e6aca](https://github.com/Stereo-Images/open/commit/b6e6acafdf3dfd01612954d8f92e1f6c99583326). This repository develops that instrument independently.

[MIT License](LICENSE). Copyright (c) 2026 Aaron Koppel.
