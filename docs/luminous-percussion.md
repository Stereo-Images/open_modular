# Luminous harmony and native percussion

This experimental format-27 arrangement keeps the existing player controls and saved-score loading. It replaces the active arrangement with held upper bells and delayed, compatible bass pivots. Historical formats, including the format-23 melodic bell-and-organ arrangement and format-26 phrase arrangement, retain their planners. It is a new arrangement, not an exact recreation of the previous four-window recording.

The drum clock belongs to the shared ensemble scheduler. It does not run in a separate timer or independently in each window. A dedicated seeded rhythm stream supplies every window, hit, micro-rest and velocity. The score records every hit; the live renderer and OfflineAudioContext use the same native synthesis. Native WAV export remains available. MP3 previews are converted from the WAV afterward; this change does not add a browser MP3 encoder.

| Control | Implemented range or rule |
| --- | --- |
| Upper establishment | 12–20 seconds before a bass pivot; the same pitches continue another 8–12 seconds |
| Upper voices | At most four distinct pitch classes, open diatonic voicings; fundamentals remain within the existing 110–415.3 Hz range |
| Bell attack | Clear strikes 5 ms; swells 1–3.5 seconds, using the existing seeded FM renderer |
| Bass | E1 minimum; 300 ms attack, restrained 0.08 note gain; planned 20–40 second tacet intervals, which can extend until the next eligible pivot |
| Drum window | 45–90 seconds; a clear upper-bell boundary can end it after 45 seconds |
| Drum-free gap | At least 60–120 seconds before the next eligible harmonic cue |
| Tempo | Fixed inside each window, 78–104 BPM; derived from the last four phrase durations, with ±3 BPM seeded variation and clamping |
| Kick spacing | For phrases ≥25 seconds, every 2–3 bars; shorter phrases every 1–2 bars, with 15% of these opportunities omitted |
| Kick placement | 15% downbeat probability, otherwise displaced to beat offsets 1.5 or 2.75; no four-on-the-floor pattern |
| Kick synthesis | Sine sweep 76→44 Hz in 35 ms; 120–180 Hz low-pass, Q 0.5; 250 ms maximum duration, gain 0.028 × velocity 0.25–0.5 |
| Hat metal | Six square oscillators at 2053 Hz × [1, 1.342, 1.781, 2.113, 2.537, 2.913], mixed with seeded white noise |
| Hat filtering | 3400 Hz high-pass, Q 0.6; 6500–8500 Hz low-pass, Q 0.5 |
| Hat envelope | Closed 35–75 ms; open 180–330 ms; gain 0.018 × velocity; 1.5 ms attack |
| Hat velocity | Ghosts 0.15–0.28; accents 0.75–1.0 |
| Hat feel | Upbeat-biased candidates, 2–4 note sixteenth/triplet skitters, ±6 ms timing variation; 1–2 beat rest zones in each bar |
| True choke | Every ringing open-hat gain ramps to 0.0001 over the incoming closed hat's seeded 10–15 ms choke time |
| Routing | Kick entirely dry; hats dry plus a 5% reflection at 29 ms, low-passed at 5500 Hz; neither enters the main bell convolver |
| Density coupling | Borrowed roots or voicings without a third use a 1.2 density multiplier; settled voicings use 0.8 |
| Entry coupling | Directly at the bass pivot/chord boundary, or delayed 1–2 seconds |
| Exits | Half of planned windows taper hit gains over their final 4 seconds; note envelopes shorten at the window/phrase boundary; a clear bell can cut the window there. All stops ramp to a quiet floor to avoid clicks. |

The tempo calculation is `clamp(104 − 26 × clamp((averagePhraseSeconds − 20)/12, 0, 1) + jitter, 78, 104)`. It runs only when a new drum window opens. Kick spacing changes with the current phrase duration without changing the hat clock. No mid-window metric modulation is implemented.

Bass pivots are tested against **every** active upper pitch class, not just one common tone. All upper notes must belong to the pivot's allowed set, and minor-ninth and tritone relations to the new bass are excluded. Borrowed candidates receive an additional 20% admission gate.

| Pivot | Root semitones above tonic | Allowed upper pitch classes relative to tonic |
| --- | --- | --- |
| I | 0 | 0, 2, 4, 7, 9, 11 |
| vi | 9 | 0, 2, 4, 7, 9, 11 |
| IV | 5 | 0, 2, 4, 5, 7, 9 |
| ii | 2 | 0, 2, 4, 5, 7, 9 |
| ♭VI | 8 | 0, 3, 7, 8, 10 |
| ♭VII | 10 | 0, 2, 5, 7, 9, 10 |

A borrowed pivot is skipped when the complete held voicing cannot support it. The held pitch classes appear in shared state as `activeUpper`; the current drum tempo appears as `tempo`. Tuning constants and planning rules are in `LuminousEnsemble` in modular-core.js; native synthesis and choke routing are in `scheduleKit` in player.js.
