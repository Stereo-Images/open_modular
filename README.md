# Open Modular

*An ensemble of independent bell voices by Aaron Koppel / Stereo Images.*

**[Open](https://stereo-images.github.io/open_modular/)**

Each player window is a voice with its own steady pulse. Up to three distinct upper voices establish a spare harmony, then a slower bass entry changes its center of gravity. Bells strike, swell, and fade at different speeds; additional windows take turns resting.

Open Modular is a separate project from [Open](https://github.com/Stereo-Images/open). The two-track *Open* EP was made with the original Open player, not this modular instrument.

## Listening

1. Visit the **[Open page](https://stereo-images.github.io/open_modular/)** and click **Open** to launch a player in a new window.
2. Choose a root tone and length, then press **Play** in that player.
3. Click **Open** again on the landing page to add another player, or use **Add a window** inside a player. Each new player stays silent until you press its **Play** button.
4. Stop or close individual players whenever you like; the others continue.

One player works on its own, repeating its held note with changing timbres and envelopes. Start two or three players to hear their pitches interact with the bass. Up to eight windows can join, with at most three upper players sounding at a time. Extra players display **Resting** and take turns automatically. The outgoing voice's complete decay and reverb finish before a waiting player takes its place. Every click opens a fresh player; the landing page stays available. If a pop-up is blocked, it offers a link to open a player in a new tab.

Use the same desktop browser, browser profile, and website for all players. The first active voice sets the root tuning for its ensemble, from 110 to 200 Hz. Short seeks an ending after about a minute; Long chooses a target between 10 and 30 minutes; Infinite continues until stopped. A player that joins the resting queue starts its length when its first turn begins. Each voice finishes independently, allowing its envelope and reverb to fade. After a site update, save your current score and reopen all player windows to use the same version together.

For separate ensembles, add `?room=name` to the Open page URL. The launcher, **Add a window**, and the player's **Open page** link preserve that room. This coordinates windows locally on one computer; it is not a networked performance between computers. Desktop shared-worker support and HTTP(S) are required. Mobile background playback is not supported.

## Sound and harmony

Every strike has an equal chance of one of three amplitude shapes. All FM partials in a bell share its envelope.

| Shape | Attack | Decay after the peak |
| --- | --- | --- |
| Original bell | 10 ms | Original long decay |
| Swell with quick fade | Uniformly 1,000–5,000 ms | Independently uniform 50–1,000 ms |
| Swell with long fade | Uniformly 1,000–5,000 ms | Fades through the original note duration |

Original note durations run from 9 to just under 28 seconds, with a 25-second planning window for ending notes. There is no separate sustain or release stage. New swells rise linearly in amplitude so their growth is audible throughout the attack, then decay exponentially. The long shape has no midpoint clamp. Both swell shapes reach silence smoothly over their final 5 ms. The ten-second convolution reverb continues after a bell stops.

Each voice chooses a fixed underlying tempo between about 4 and 20 BPM, then rests through pulses to leave at least 12 seconds between its strikes, often longer. The spacing follows the sounding duration, with occasional additional rests. Its clock never changes phase. When two or more accepted strikes meet within 120 ms, their participating upper pitches can change together. The same pair must drift apart before another encounter; accepted changes are at least 20 seconds apart. Rotation of extra windows starts a new held voice, with a nominal 60–90 seconds between handovers, deferred while bass or outgoing tails are sounding.

Upper players never hold the same pitch class, including octave doublings. The shared harmony favors common tones and small melodic moves, with major and minor triads, seventh chords, and occasional key changes. Voicings that allow several contrasting bass roots are preferred. If no such voicing is available, a compatible distinct pitch takes priority over silencing a player. New choices account for held notes and prominent decays, including the later peaks of five-second swells.

The bass waits 15–25 seconds after a complete upper voicing settles, and waits longer if a safe entry is unavailable or too few upper voices are still ringing. It chooses a diatonic root absent from the upper pitch classes, below every held note. With C–E–G above it, eligible roots include A, F, and D: Am7, Fmaj9 without its third, and D9sus4 without its fifth. A repeated entry chooses a different root whenever another compatible one is available.

With just an open fifth above it, a bass entry occasionally uses a borrowed root outside the home scale (15% of eligible choices). C–G can become A♭–C–G, an A♭maj7 shell without its fifth. The major seventh must be spaced across at least eleven semitones; adjacent semitones and unprepared tritones are excluded from these bass voicings. These are compositional checks on nominal pitches, not a guarantee that FM partials will never beat or sound tense.

The centered bass uses a 3–4 second linear swell, a peak gain of 0.16–0.22, and a 28-second total envelope. Its range extends down to 65.41 Hz (up to 174.62 Hz) to make low contrasting roots available. Upper pitches and player rotation remain fixed until that bass and its complete reverb tail finish. A further 20–35 second bass-free interval leaves room for the upper harmony to change. Stereo positions, bell brightness, and levels continue to adapt to the active ensemble.

## Keeping a performance

Open **Keep a performance** in any player to save an ensemble score (`.json`) or export a 16-bit stereo WAV at 44.1 kHz. A score captures all voices' planned events from the most recent 30 minutes, through the time of the request. Load a saved score to replay or export the ensemble in one player.

Keep the JSON to reproduce a performance. An ensemble seed alone cannot capture when players joined or left. Version-6 scores retain the timed upper notes, independent bass entries, stereo trajectories, brightness, and envelopes. Saved version-1 through version-5 scores retain their original rendering rules, including the earlier one-second swells; loading an old score does not rewrite it with the new harmony or attacks. Save before closing every player window or starting a fresh ensemble.

Envelope choices use a dedicated random stream derived from each event seed. Rest spacing, rotation, bass choices, and musical planning have separate seeded streams. New performances intentionally use the new harmony and spacing rules; matching seeds and membership history reproduce them. Live playback, score replay, and export share the envelope renderer. A WAV includes the planned notes and full reverb tails; browser stalls, abrupt window closures, and each live window's independently moving room filters may make the live mix differ. Long exports require substantial memory.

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
