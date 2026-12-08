# Open Modular

**v0.1.0 · Development release**

*Bells, bass, and quiet organ chords by Aaron Koppel / Stereo Images.*

**[Open](https://stereo-images.github.io/open_modular/)**

Each player window is a voice with its own steady pulse. Up to four distinct bell voices establish an extended harmony, then a slower bass entry changes its center of gravity. Fuller passages give way to two or three upper voices. Quiet, sustained organ chords, usually in a lower octave, provide a recurring harmonic anchor, with slowly changing color, gentle flanging, and a moving filter. Bells strike, swell, and fade at different speeds; additional windows take turns resting.

Open Modular is a separate project from [Open](https://github.com/Stereo-Images/open). The two-track *Open* EP was made with the original Open player, not this modular instrument.

## Listening

1. Visit the **[Open page](https://stereo-images.github.io/open_modular/)** and click **Open** to launch a player in a new window.
2. Choose a root tone and length, then press **Play** in that player.
3. Click **Open** again on the landing page to add another player, or use **Add a window** inside a player. Each new player stays silent until you press its **Play** button.
4. Stop or close individual players whenever you like; the others continue.

One player works on its own, repeating its held note with changing timbres and envelopes. Two or more players can receive automatic bass and organ entries. **Four playing windows provide up to four upper bell voices plus bass and occasional organ chords; no extra window is needed.** One of the existing players sounds the bass and organ alongside its own bell. Three windows still provide up to three bells plus the automatic accompaniment.

Up to eight windows can join, with at most four upper players sounding at a time. Extra players display **Resting** and take turns automatically. Even with just three or four windows, the ensemble periodically thins to two or three upper voices before expanding again. The outgoing voice's complete decay and reverb finish before a waiting player takes its place. Every click opens a fresh player; the landing page stays available. If a pop-up is blocked, it offers a link to open a player in a new tab.

Use the same desktop browser, browser profile, and website for all players. The first active voice sets the root tuning for its ensemble, from **110 to 200 Hz** in 1 Hz steps (default **121 Hz**). Short seeks an ending after about a minute; Long chooses a target between 10 and 30 minutes; Infinite continues until stopped. A player that joins the resting queue starts its length when its first turn begins. Each voice finishes independently, allowing its envelope and reverb to fade. After a site update, save your current score and reopen all player windows to use the same version together.

For separate ensembles, add `?room=name` to the Open page URL. The launcher, **Add a window**, and the player's **Open page** link preserve that room. This coordinates windows locally on one computer; it is not a networked performance between computers. Desktop shared-worker support and HTTP(S) are required. Mobile background playback is not supported.

## Sound and harmony

Bells, bass, and organ use their restored higher register with gentle high-pass filtering. The latest version prevents different bell players from doubling a still-ringing pitch and gives nearby strikes contrasting envelopes. Long tails and a recurring quiet organ carry the harmony between sparse strikes. Bells retain a distinct resonant edge: FM depth, filtering, and pitch spread sit between the earlier metallic sound and the softer first organ version. Most strikes retain their inharmonic modulation ratios; 35% use integer ratios for occasional smoother color. The quieter organ usually sits below the bells. Each strike starts with weights of 40% original bell, 40% swell with a long fade, and 20% swell with a quick fade. These weights are renormalized among the available gestures when another player has struck within the preceding five seconds: two nearby players cannot both use the original or quick-fade gesture, and two long swells must have attack durations at least one second apart. All FM partials within one bell share that bell’s envelope; different players receive separate plans.

| Shape | Attack | Decay after the peak |
| --- | --- | --- |
| Original bell | 10 ms | Fades through a 30–60 second note |
| Swell with quick fade | Uniformly 1,000–5,000 ms | Independently uniform 50–1,000 ms |
| Swell with long fade | Uniformly within the available parts of 1,000–5,000 ms | Fades through a 30–60 second note |

A long swell excludes attack durations within one second of another player’s recent long-swell attack, then samples uniformly across the remaining intervals. Isolated strikes retain the original probabilities and full attack range. Quick-fade attack and decay use separate random draws.

Long bell envelopes last from 30 to just under 60 seconds in total, with a 45-second envelope for long ending notes. Slow attacks leave roughly 25–59 seconds of decay after the peak. Quick fades retain their independent 50–1,000 ms decay and a compact synthesis window. There is no separate sustain or release stage. New swells rise linearly in amplitude so their growth is audible throughout the attack, then decay exponentially. The long shape has no midpoint clamp. Both swell shapes reach silence smoothly over their final 5 ms. The convolution room lasts up to 25 seconds after each sound stops. Its full tail is included in natural endings and WAV exports.

Each voice chooses a fixed underlying tempo between about 4 and 20 BPM, then rests through pulses to leave at least 9 seconds between its strikes, or 12 seconds when all four upper voices are active, plus up to 3 seconds of seeded spacing variation. Long tails overlap subsequent strikes instead of extending that waiting time; an eligible pulse has an 8% chance of an additional rest. The entire ensemble accepts at most 15 bell strikes in any rolling minute; delayed bass entries are separate. Its clocks never change phase. When two or more accepted strikes meet within 120 ms, their participating upper pitches can change together. The same pair must drift apart before another encounter; accepted changes are at least 20 seconds apart.

Fuller passages have a nominal duration of 90–135 seconds. Thinner passages hold two or three upper voices for 40–70 seconds after outgoing tails finish; three-window ensembles thin to two, while one- and two-window ensembles keep their available voices. Changes wait for an ongoing bass or organ chord and its reverb to finish. Extra windows rotate through the available places, with nominal 60–90 second handovers during fuller passages. No envelope or reverb is cut short to change the texture.

A bell player reserves its pitch class through the complete dry decay and reverb tail, including after changing pitch, finishing, or leaving. Other bell players cannot take that class, even in another octave, until the tail ends. A voice can still repeat its own held pitch with overlapping decays. If a proposed harmony change would cause doubling, the players retain their current pitches until a safe opportunity. The shared harmony favors common tones and small melodic moves, with added weight for major and minor ninths, 6/9 chords, and extended suspended chords. Minor elevenths, thirteenths, and occasional major-ninth/sharp-eleventh colors are available when the pitches and spacing fit. Seventh chords and simpler shapes remain possible, with occasional key changes.

The planner considers upper notes and potential bass roots together, looking ahead to leave room for a fourth distinct pitch. Voicings that allow several contrasting bass roots are preferred. If that is unavailable, a playable distinct pitch takes priority over silencing a player. New choices account for held notes and prominent decays, including the later peaks of five-second swells and the lingering room. Player handovers wait for the complete envelope and reverb. Extensions are selected as part of compatible chord families, not added indiscriminately.

For example, bass C under E–G–B–D gives Cmaj9; bass A under C–E–G–B gives Am9. The same C–E–G–B upper notes can also take F below them for Fmaj9♯11 without its third, or D for D13sus4 without its fifth. These examples describe available voicings, not a fixed progression. Thin passages can omit chord members while retaining their characteristic sevenths and extensions.

The bass waits 15–25 seconds after a complete upper voicing settles, and waits longer if a safe entry is unavailable or too few upper voices are still ringing. It chooses a diatonic root absent from the upper pitch classes, below every held note. With C–E–G above it, eligible roots include A, F, and D: Am7, Fmaj9 without its third, and D9sus4 without its fifth. A repeated entry chooses a different root whenever another compatible one is available.

With just an open fifth above it, a bass entry occasionally uses a borrowed root outside the home scale (15% of eligible choices). C–G can become A♭–C–G, an A♭maj7 shell without its fifth. Major sevenths span at least eleven semitones. A sharp eleventh above the bass must span at least eighteen semitones, and tritones among upper notes require a supporting chord. Adjacent semitones remain excluded from the low bell voicings. These are compositional checks on nominal pitches, not a guarantee that FM partials will never beat or sound tense.

The centered bass uses a 3–4 second linear swell, a peak gain of 0.16–0.22, and a 28-second total envelope. Its range is **41.2–174.62 Hz**, extending down to approximately **E1**, with a gentle preference for lower octaves. The exact notes depend on the ensemble tuning; upper bells span **110–415.30 Hz** (A2 to approximately G♯4). Upper pitches and player rotation remain fixed until the bass, any accompanying organ, and their complete reverb tails finish. A further 20–35 second bass-free interval leaves room for the upper harmony to change. Stereo positions, bell brightness, and levels continue to adapt to the active ensemble.

The organ joins the first bass entry that admits a safe voicing, then has a 65% chance of returning at later eligible entries. Each chord lasts **55–75 seconds**, with an **8–12 second rise**, **16–24 second hold**, and a long fade. Its total peak gain is **0.04–0.05**, shared among four or five notes, half the level of the first organ version (about 6 dB lower). It supplies the selected bass root plus the chord’s third or suspended fourth, characteristic seventh or sixth, and an extension. Held bells and prominent tails constrain its spacing. This keeps a harmonic foundation between bell strikes without bringing the organ forward in the mix.

At 85% of organ entries, the planner first seeks a low voicing within **41.2–261.625 Hz**. It retains the same chord tones but can move individual notes by additional octaves to avoid cramped intervals with the bass, bells, and other organ notes. Low seconds are excluded, and the organ root stays below its guide tones. If no safe lower voicing fits, it uses the higher register; the remaining 15% also allow that higher color, up to **523.25 Hz**. Both organ registers, along with the bass and bells, are restored to their earlier octave; the organ keeps its quiet level and preference for voicings below the bells.

The organ uses six gently filtered harmonic partials, with seeded changes in registration and filter color. A very slow **flanger** blends **25% delayed signal** with 75% direct signal: its delay sweeps between **2 and 8 ms** over **180–300 seconds**. A separate low-pass sweep blends **40% filtered signal with 60% dry signal**, moving roughly between **380 and 2,140 Hz** over **100–180 seconds**. The sweep directions and rates vary reproducibly between organ tones. There is no feedback loop, and the earlier subtle pitch drift remains. The chord stays in the same harmony throughout its movement.

The organ’s reverb send has a **+6 dB high shelf at 1,800 Hz**. A quiet, independently seeded breath-noise layer, filtered between approximately **1,800 and 6,500 Hz**, supplies an airy hiss for that send. It follows the organ’s attack, hold, and fade and shares the flange and filter movement, but has **no direct output**. The existing room softens and diffuses it; its full tail is included in playback and export. The direct organ retains its quiet level; the air layer and slow effects keep their previous frequency ranges and rates above the restored notes.

Every bell, bass, and organ tone passes through a gentle **12 dB/octave high-pass filter** before reaching the dry mix or reverb. Its cutoff follows 30% of the note’s fundamental, bounded to **12–55 Hz**, keeping the cutoff below each fundamental. The reverb send is high-passed at **60 Hz**, its return at **40 Hz**, and the final output at **12 Hz**. These filters reduce subsonic energy and low-frequency accumulation while preserving the existing room duration and bright organ air. The instrument and final-mix cutoffs remain well below the lowest E1 fundamental; its reverberation is more strongly filtered. Live playback, recording, replay, and WAV export use the same filtering.

The room uses spectral shaping: complementary frequency bands around 300 Hz and 1,800 Hz have maximum decay lengths of **25 seconds for the low band**, **18 seconds for the body**, and **8 seconds for the highs**. The high band also starts at a lower level. Broad, slowly moving filters gently color the reverb send without a separate direct resonant layer. This is frequency-shaped convolution, with no pitch shifting or spectral freeze.

## Keeping a performance

Open **Keep a performance** in any player to save an ensemble score (`.json`) or export a 16-bit stereo WAV at 44.1 kHz. A score captures all voices' planned events from the most recent 30 minutes, through the time of the request. Load a saved score to replay or export the ensemble in one player.

Keep the JSON to reproduce a performance. An ensemble seed alone cannot capture when players joined or left. Version-14 scores store the chosen contrasting envelopes and all timed notes, pitches, root tuning, bass and organ entries, stereo trajectories, and brightness; event seeds reproduce the organ color, flange, moving filter, breath noise, and bell timbres. Version-13 scores retain their recorded pitches and envelopes, including any overlaps or matching gestures already in the score. Version-12 scores retain their lower octave and high-pass filtering. Version-11 scores retain their existing register and unfiltered instrument/mix paths, including the organ flange and air layer. Version-10 scores keep the previous organ phaser, lower organ register, and more resonant bells without the new air layer. Version-9 scores retain the earlier higher, louder organ and softer bells. The recorded events preserve the fuller and thinner passages. Version-8 scores keep their earlier bell timbres and classic 25-second room. Saved version-1 through version-7 scores retain their original timing, envelopes, and ten-second room: version 5 keeps its earlier one-second swells, version 6 keeps its three-voice composition and five-second swells, and version 7 keeps its shorter quartet envelopes. Loading an old score does not rewrite its harmony, density, or attacks. Save before closing every player window or starting a fresh ensemble.

Envelope choices use a dedicated random stream derived from each event seed. Rest spacing, player rotation, fuller/thinner passages, bass choices, organ decisions, organ effects and noise, timbre, and musical planning have separate seeded streams. New performances intentionally use the pitch-reservation and envelope-contrast rules; matching seeds and membership history reproduce them. Live playback, score replay, and export share the bell, bass, organ, effects, and room renderers. Each modular window plays only its own assigned live events through one audible Web Audio output. A separate stream receives the same mix for recording, without an audio element playing a second copy. This also applies when replaying older scores in the modular player; their synthesis and exported audio remain unchanged. The solo player retains its existing output routing. A WAV includes the planned notes and full reverb tails; browser stalls, abrupt window closures, and each live window's independently moving room filters may make the live mix differ. Long exports require substantial memory.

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
