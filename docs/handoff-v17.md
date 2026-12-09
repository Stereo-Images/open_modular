# Historical handoff planner

These notes describe score format 17. They are retained for earlier performances; the current player uses synchronized chord blocks. See the [current README](../README.md).

# Open Modular

**v0.1.0 · Development release**

*Bells, bass, and quiet organ chords by Aaron Koppel / Stereo Images.*

**[Open](https://stereo-images.github.io/open_modular/)**

Each player window contributes a bell voice to a shared conductor. Up to four upper players take turns developing a harmony, with at most three bell events in the foreground. A fading tone hands the room to another player; a slower bass entry can change the meaning of the bells already ringing. Quiet, sustained organ chords, usually in a lower octave, provide a recurring harmonic anchor. Bells strike, swell, move through a chord, and occasionally answer one another. Additional windows take turns resting.

Open Modular is a separate project from [Open](https://github.com/Stereo-Images/open). The two-track *Open* EP was made with the original Open player, not this modular instrument.

## Listening

1. Visit the **[Open page](https://stereo-images.github.io/open_modular/)** and click **Open** to launch a player in a new window.
2. Choose a root tone and length, then press **Play** in that player.
3. Click **Open** again on the landing page to add another player, or use **Add a window** inside a player. Each new player stays silent until you press its **Play** button.
4. Stop or close individual players whenever you like; the others continue.

One player works on its own, developing a small diatonic line with changing registers, timbres, and envelopes. Two or more players can receive automatic bass and organ entries. **Four playing windows provide four available upper bell voices plus bass and occasional organ chords; no extra window is needed.** At most three bell events occupy the foreground at once; the fourth player can enter as an earlier sound fades. One existing player sounds the bass and organ alongside its own bell. Three windows provide three available bells plus the same automatic accompaniment.

Up to eight windows can join, with at most four upper players sounding at a time. Extra players display **Resting** and take turns automatically. Even with just three or four windows, the ensemble periodically thins to two or three upper voices before expanding again. The outgoing voice's complete decay and reverb finish before a waiting player takes its place. Every click opens a fresh player; the landing page stays available. If a pop-up is blocked, it offers a link to open a player in a new tab.

Use the same desktop browser, browser profile, and website for all players. The first active voice sets the root tuning for its ensemble, from **110 to 200 Hz** in 1 Hz steps (default **121 Hz**). A solo Short seeks an ending after about a minute; an all-Short ensemble makes room for one exposed passage and a fuller return before ending, so it runs longer; Long chooses a target between 10 and 30 minutes; Infinite continues until stopped. A player that joins the resting queue starts its length when its first turn begins. Voices with different lengths can finish independently; when the whole remaining group is finite, a shared closing passage coordinates the final entries. Envelopes and reverb always finish naturally. After a site update, save your current score and reopen all player windows to use the same version together.

For separate ensembles, add `?room=name` to the Open page URL. The launcher, **Add a window**, and the player's **Open page** link preserve that room. This coordinates windows locally on one computer; it is not a networked performance between computers. Desktop shared-worker support and HTTP(S) are required. Mobile background playback is not supported.

## Sound and harmony

Bells, bass, and organ use their restored higher register with gentle high-pass filtering. The shared conductor now coordinates tail handoffs, movement within chords, and compatible bass reinterpretations. Different bell players cannot double a still-ringing pitch, and nearby strikes receive contrasting envelopes. Long tails and a recurring quiet organ carry the harmony between entries. Each window now keeps a **persistent bell timbre**. Its seeded profile specifies an FM overtone ratio, modulation depth, filter range, stereo-independent carrier spread, and partial balance. Up to eight joined windows receive distinct profiles. Small seeded variations color each strike while pitches and envelopes remain free to change. A resting player retains its identity when it returns. All FM partials within one bell share its envelope. The profile is recorded in the score and used identically for live playback, replay, and export; older saved scores keep their original per-strike timbres.

| Shape | Attack | Decay after the peak |
| --- | --- | --- |
| Original bell | 10 ms | Fades through a 30–60 second note |
| Swell with quick fade | Uniformly 1,000–5,000 ms | Independently uniform 50–1,000 ms |
| Swell with long fade | Uniformly within the available parts of 1,000–5,000 ms | Fades through a 30–60 second note |

Ordinary pulse entries start with gesture weights of 40% original, 40% long swell, and 20% quick fade. Nearby players cannot both use original or quick-fade gestures within five seconds. Long swells exclude attacks within one second of another player’s nearby long-swell attack, then sample uniformly across the remaining intervals. Reserved future entries also constrain these choices. Handoffs and ending notes use lasting gestures; an available long swell is favored for a response. Quick-fade attack and decay use separate random draws.

Long bell envelopes last from 30 to just under 60 seconds in total, with a 45-second envelope for long ending notes. Slow attacks leave roughly 25–59 seconds of decay after the peak. Quick fades retain their independent 50–1,000 ms decay and a compact synthesis window. There is no separate sustain or release stage. New swells rise linearly in amplitude so their growth is audible throughout the attack, then decay exponentially. The long shape has no midpoint clamp. Both swell shapes reach silence smoothly over their final 5 ms. The convolution room lasts up to 25 seconds after each sound stops. Its full tail is included in natural endings and WAV exports.

Each voice retains its own underlying tempo between about 4 and 20 BPM. Ordinary entries can use those pulses, but independent random rests no longer determine continuity. The conductor forecasts the bell envelopes and a modeled room contribution about ten seconds ahead. It treats roughly 20% of each bell’s peak as the foreground boundary, entering the count at 22% and leaving at 18%. When only one foreground tail remains, it reserves one handoff, aiming for an audible rise 1–3 seconds later. Slow attacks are started early enough to account for their rise. Up to three foreground bell events are allowed, including overlapping strikes from the same window and already scheduled attacks; oscillator partials are not counted as separate bells.

A handoff can fall between a player’s regular pulses without shifting that clock’s phase. Players leave at least six seconds between their own strikes, and the ensemble retains its maximum of 15 bell strikes in any rolling minute. Those limits, unavailable players, and harmonic constraints can defer an entry. Handoffs use an original bell or a long swell so a quick fade cannot be the sole new support. After an original strike, the conductor may reserve another player’s long swell 2–4 seconds later when room and pitch constraints permit it. The scheduler uses deterministic predictions, not microphone or analyser readings; the thresholds describe its model rather than exact perceived loudness.

The shared chord state records its bass root, chord tones, age, accepted entry count, pending suspension, and freeze interval. The first three to five entries mostly develop the chord. Pivot probability rises toward 100% as the chord reaches 25–40 seconds or accumulates further entries. This requests a compatible change; it never forces a clash or cuts off a tail. A rejected change leaves the pressure in place. Harmonic movement no longer depends on two clocks meeting.

Within a chord, a player can choose another available chord tone, move its own pitch by an octave, or repeat it with a different envelope. A single-voice pivot moves just one player by one or two semitones to another diatonic pitch while the others retain their notes. One compatible 9th or 4th may act as a temporary suspension, with its resolution reserved in advance and played at that performer’s next entry. Suspensions avoid exposed semitone clashes and tritones against the other voices. Upper movement stays in the home diatonic scale.

For a bass reinterpretation, the conductor tests the held upper pitches, significant old tails, and sustaining organ against its chord families. C–E–G can become Am7 over A, an Fmaj9 shell over F, or a D9sus4 shell over D. An exposed home tonic–fifth pair can occasionally admit a borrowed flat-six bass: C–G over A-flat forms an A-flat-major-seventh shell. Borrowing has a 10% chance when eligible, with at least three minutes between borrowed entries; other chromatic roots are excluded. These are examples of pitch relationships, not a change to the ensemble’s chosen tuning.

The first thinning request comes after 30–40 seconds, once any bass-arrival freeze permits it. Later fuller passages last roughly 90–135 seconds. Thinning leaves two upper players, suppresses new bass and organ entries, and waits for all outgoing bell, bass, and organ tails to finish. Only then does a **10-second passage of two bare bells** begin. Their per-strike levels stay at the quartet scale, allowing the total weight to fall as voices drop out. The ensemble subsequently opens back to four available bells and seeks a compatible bass entry. Existing pitches can briefly remain fixed while the fuller chord assembles. Extra windows still rotate through the available places. One player remains a solo voice; if players leave, the available group can be smaller. No decay or room tail is cut to create the contrast. An all-Short group extends its deadlines to accommodate this first arc and its closing passage.

A bell player reserves its pitch class through the complete dry decay and reverb tail, including after changing pitch, finishing, or leaving. Other bell players cannot take that class, even in another octave, until the tail ends. A voice can repeat its own pitch with overlapping decays, subject to the foreground ceiling. Quieter tails stop occupying foreground capacity while their pitch ownership remains intact. The planner checks significant pitched tails, including the organ, before accepting a new pitch or bass root. Major/minor ninths, 6/9 chords, suspended extensions, minor elevenths, thirteenths, and safely spaced major-ninth/sharp-eleventh colors remain available.

Each player remembers its first two or three changing bell pitches as a small gesture. After about 70 seconds, it can recall those pitches in their original order on its ordinary entries, using fresh envelopes and spacing. Later returns are separated by 70–130 seconds. A return waits for compatible harmony and unoccupied pitch classes; an unfinished attempt is abandoned after 40 seconds rather than forcing a clash. It can therefore recur over a different compatible bass, or appear as a fragment.

Some bass entries arrive after the upper bells have grown quieter. On those occasions, a seeded choice lets the bass lead: the organ sits out, the low swell comes first, and upper re-articulations resume at staggered times beginning two seconds after the swell peaks. Existing bell tails continue sounding, and their pitches remain fixed through the arrival freeze. Other entries retain the bells-first reinterpretation of clearly ringing tones.

After an organ chord, there is a 45% chance of an intentional withdrawal. Once its complete fade, room tail, and usual rest have finished, the next eligible organ entry is skipped and another 45–70 seconds are left open for bells and bass. The existing organ sound is never gated off to create that space.

When every remaining player has a finite deadline and has entered, the last quarter of a Short performance (or up to 45 seconds of a longer one) becomes a closing passage. New bass pivots, organ entries, suspensions, and texture rotations cease. A compatible earlier voicing and each player's opening pitch are favored where the held tones and tails allow. Final bell entries are staggered; one designated voice waits until the others have made their closing entries, then leaves the last long tone. Full decays and room sound continue. Mixed ensembles containing an uncapped Infinite voice keep developing; a new player joining during the coda cancels that shared ending.

Occasional struck bells move into the upper part of the existing register (at least 260 Hz), with clearer harmonic partials and a more open filter. These accents replace an already scheduled strike, retain its envelope and level, and occur no more often than once every 25 seconds. The organ remains quiet underneath them.

The conductor checks for bass-pivot opportunities every half second once the chord has settled for 15 seconds. It can reserve an entry when at least two held bells are predicted to remain clearly audible through the bass swell, without waiting for the next bell strike. Existing bass-tail spacing, organ compatibility, and the upper-voice freeze still apply.

Harmonic development also retains up to eight earlier harmonic states. Compatible earlier chords receive extra weight in single-voice moves; a bass choice has a 30% chance to use an available remembered chord when the current ringing notes permit it. These are preferences, not a fixed repeating progression.

A bass reinterpretation can carry a held bell into a seventh or ninth, reserve a nearby third or fifth for its resolution, and let it resolve after the arrival freeze once the old tails permit that move. Other players leave that resolution pitch class available. Wide diatonic sevenths can also participate in temporary suspensions; close semitone clashes remain excluded and chordal tritones require at least an octave plus a tritone of separation.

Organ voicings retain their root and defining guide tones, then prioritize colors missing from the bells. Duplicated bell pitch classes receive slightly less organ gain, with the total chord held quietly at 0.04–0.044. The bass, organ effects, long tails, and foreground density limits retain their existing roles. These choices apply to live composition and generated full performances; saved scores retain their recorded pitches and gains.

The planner considers upper notes and potential bass roots together, looking ahead to leave room for a fourth distinct pitch and preferring voicings that can realize full major/minor ninths. Safe common tones and small moves preserve continuity. A change must fit what is still ringing, not merely the newly selected chord label. Faint room sound is allowed to finish naturally. These constraints shape the planned harmony; they do not promise that FM partials or overlapping decays will never beat or sound tense.

The centered bass keeps its 3–4 second linear swell, peak gain of 0.16–0.22, and 28-second total envelope. Its range remains **41.2–174.62 Hz**, down to approximately **E1**, with a gentle preference for lower octaves. Upper bells remain within **110–415.30 Hz**. A bass entry waits for at least 15 seconds in the current harmonic state. Upper pitch choices then remain fixed through the bass swell and for 10–15 seconds after its peak. Compatible movement can resume while the bass and organ fade; their remaining pitches still constrain new choices. A previous bass’s full dry sound and room finish before another bass starts. Stereo positions, brightness, and levels continue adapting to the ensemble.

The organ joins the first bass entry that admits a safe voicing, then has a 65% chance of returning at later eligible entries. Each chord lasts **55–75 seconds**, with an **8–12 second rise**, **16–24 second hold**, and a long fade. Its total peak gain is **0.04–0.044**, shared among four or five notes, half the level of the first organ version (about 6 dB lower). It supplies the selected bass root plus the chord’s third or suspended fourth, characteristic seventh or sixth, and an extension. Held bells and prominent tails constrain its spacing. This keeps a harmonic foundation between bell strikes without bringing the organ forward in the mix.

At 85% of organ entries, the planner first seeks a low voicing within **41.2–261.625 Hz**. It retains the same chord tones but can move individual notes by additional octaves to avoid cramped intervals with the bass, bells, and other organ notes. Low seconds are excluded, and the organ root stays below its guide tones. If no safe lower voicing fits, it uses the higher register; the remaining 15% also allow that higher color, up to **523.25 Hz**. Both organ registers, along with the bass and bells, are restored to their earlier octave; the organ keeps its quiet level and preference for voicings below the bells.

The organ uses six gently filtered harmonic partials, with seeded changes in registration and filter color. A very slow **flanger** blends **25% delayed signal** with 75% direct signal: its delay sweeps between **2 and 8 ms** over **180–300 seconds**. A separate low-pass sweep blends **40% filtered signal with 60% dry signal**, moving roughly between **380 and 2,140 Hz** over **100–180 seconds**. The sweep directions and rates vary reproducibly between organ tones. There is no feedback loop, and the earlier subtle pitch drift remains. The chord stays in the same harmony throughout its movement.

The organ’s reverb send has a **+6 dB high shelf at 1,800 Hz**. A quiet, independently seeded breath-noise layer, filtered between approximately **1,800 and 6,500 Hz**, supplies an airy hiss for that send. It follows the organ’s attack, hold, and fade and shares the flange and filter movement, but has **no direct output**. The existing room softens and diffuses it; its full tail is included in playback and export. The direct organ retains its quiet level; the air layer and slow effects keep their previous frequency ranges and rates above the restored notes.

Every bell, bass, and organ tone passes through a gentle **12 dB/octave high-pass filter** before reaching the dry mix or reverb. Its cutoff follows 30% of the note’s fundamental, bounded to **12–55 Hz**, keeping the cutoff below each fundamental. The reverb send is high-passed at **60 Hz**, its return at **40 Hz**, and the final output at **12 Hz**. These filters reduce subsonic energy and low-frequency accumulation while preserving the existing room duration and bright organ air. The instrument and final-mix cutoffs remain well below the lowest E1 fundamental; its reverberation is more strongly filtered. Live playback, recording, replay, and WAV export use the same filtering.

The room uses spectral shaping: complementary frequency bands around 300 Hz and 1,800 Hz have maximum decay lengths of **25 seconds for the low band**, **18 seconds for the body**, and **8 seconds for the highs**. The high band also starts at a lower level. Broad, slowly moving filters gently color the reverb send without a separate direct resonant layer. This is frequency-shaped convolution, with no pitch shifting or spectral freeze.

## Keeping a performance

Open **Keep a performance** in any player to save an ensemble score (`.json`) or generate a full performance as a 16-bit stereo WAV at 44.1 kHz. Full performance export uses the seeds and length settings of the group present at the most recent player join, starting those players together. It composes independently of live playback: Short includes the ensemble contrast arc when two or more players participate, Long uses its seeded 10–30 minute lengths, and Infinite exports approximately 30 minutes including its closing passage and tails. The export planner reserves the final minute of its 30-minute entry limit for closing gestures, so very long targets are capped at 29 minutes before those gestures. Complete sound and reverb tails are rendered afterward. This is a new deterministic arrangement, not a recording of the live joining and leaving history. The generated score becomes available through Save loaded score, replay, and repeated WAV export in the exporting window. A score captures all voices' planned events from the most recent 30 minutes, through the time of the request. Load a saved score to replay or export the ensemble in one player.

Keep the JSON to reproduce a performance. An ensemble seed alone cannot capture when players joined or left. Version-15 scores store all chosen notes, handoff timings, contrasting envelopes, root tuning, bass and organ entries, stereo trajectories, and brightness; event seeds reproduce the organ color, flange, moving filter, breath noise, and bell timbres. Version-14 scores retain their recorded clock-meeting composition, pitches, and contrasting envelopes. Version-13 scores retain their recorded pitches and envelopes, including any overlaps or matching gestures already in the score. Version-12 scores retain their lower octave and high-pass filtering. Version-11 scores retain their existing register and unfiltered instrument/mix paths, including the organ flange and air layer. Version-10 scores keep the previous organ phaser, lower organ register, and more resonant bells without the new air layer. Version-9 scores retain the earlier higher, louder organ and softer bells. The recorded events preserve the fuller and thinner passages. Version-8 scores keep their earlier bell timbres and classic 25-second room. Saved version-1 through version-7 scores retain their original timing, envelopes, and ten-second room: version 5 keeps its earlier one-second swells, version 6 keeps its three-voice composition and five-second swells, and version 7 keeps its shorter quartet envelopes. Loading an old score does not rewrite its harmony, density, or attacks. Save before closing every player window or starting a fresh ensemble.

Envelope choices use a dedicated stream derived from each event seed. Handoffs, harmonic decisions, bass, freezes, rotation, texture, production, organ decisions, and organ effects use separate seeded streams. Matching seeds and membership history reproduce the new composition; saved scores preserve the exact events for replay. New performances intentionally differ from the previous planner. Live playback, score replay, and export share the bell, bass, organ, effects, and room renderers. The conductor and new bell renderer also share the same gain breakpoints. Each modular window plays only its assigned live events through one audible Web Audio output, while recording receives the same mix through a separate stream. The solo player retains its existing generator and output routing. A WAV includes the planned notes and full reverb tails; browser stalls, abrupt window closures, and each live window’s independently moving room filters may make the live mix differ. Long exports require substantial memory.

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

See [the testing notes](../tests/README.md) for coverage and rendering tolerances.

## Origins and license

The starting point was the November 6, 2026 modular revision of Open, [b6e6aca](https://github.com/Stereo-Images/open/commit/b6e6acafdf3dfd01612954d8f92e1f6c99583326). This repository develops that instrument independently.

[MIT License](../LICENSE). Copyright (c) 2026 Aaron Koppel.

New performances use score format 17 (the project remains v0.1.0). Their WAV exports render the full room first, then remove only final padding below −80 dBFS in both channels, retaining two seconds after the last above-threshold sample and at least two seconds beyond every dry note. A 50 ms taper ends the remaining near-silence cleanly. Interior pauses are never trimmed. Earlier saved scores retain their previous rendering behavior.
