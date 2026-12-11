# Four-voice harmonic memory

> Historical format-39/40 experiment. New performances restore the bell-and-organ reference in format 41; see the main README.

Score format 39 refines the existing four melodic slots, shared audio host, stereo positions, Short/Long section map and spectral room. It uses one FM bell family for every upper slot, with one automatic bass root and the existing optional drummer window. The original solo Open and saved format-38 performances keep their sound.

The harmonic vocabulary and related-key routes come from format 38. Within each tonal chapter, the conductor states a two-harmony cell, repeats it with fresh bell gestures, then advances through the existing progression. A chapter change starts a new cell. The opening voicings return during the existing recollection and coda. The harmony supplies the recognizable structure; thinning and drum windows support it. After four identical exposed bell strikes, a different chord tone turns the line; a repeated harmony does not require an indefinitely repeated note.

Upper voicings have a seeded 12–24 second hold target. Compatible pitches remain ringing across a bass pivot. A transition may wait for a conflicting tail to finish its smooth fade, or for the next free bell boundary; the bass then enters on the continuous quarter-note grid. Those delays do not alter the drum clock.

## Parameter audit

| Parameter | Implemented value |
| --- | --- |
| Master tempo | One integer 86–96 BPM from the ensemble seed; the same tempo and quarter-note phase throughout the piece |
| Upper FM sustain | Ratios 0.5, 1, 2, 3; starting index 0.15–0.70, moving to `max(0.15, 0.65 × index)` by note end |
| Subharmonic safeguard | Ratio 0.5 only when the carrier is at least 480 Hz, so its lowest sideband remains at least 240 Hz |
| Metallic attack | Separate sine modulator at √2 or 2.76 times the carrier; index 1.0–2.8 exponentially falls to 0.001 in 80–170 ms, then ramps to zero and stops in 10 ms; total 90–180 ms |
| Upper envelope | Strikes 6–45 ms; 16% chance of a 0.6–1.4 s swell when duration permits; body 0.38–0.58; release 0.3–0.85 s, capped at one quarter of note length |
| Upper duration and warmth | 1–8 s dry duration; 950–4200 Hz low-pass; stereo drift within ±0.04 of each existing position, bounded to ±0.6 |
| Low register | Only the bass generation below 220 Hz; selected bass fundamentals 41.2–110 Hz; upper fundamentals strictly above 240 Hz, up to 1320 Hz |
| Bass synthesis | Harmonic ratio 1, index 0.12–0.30, low-pass 180–450 Hz; no inharmonic modulator; 0.25–0.65 s attack, centered stereo |
| Upper spacing | At most four audible upper pitch generations; distinct upper pitch classes; at least 4 semitones between upper pitches and 7 above the bass |
| Anti-clash | Ascending absolute intervals congruent to 1 or 6 modulo 12: includes 1, 6, 13, 18, 25… semitones. Major sevenths (11) and major ninths (14) remain available |
| Tail grooming | Gain to exact zero and low-pass toward 280 Hz over 1.5–2.2 s; covers dry signal and its entire wet return; conflicting new tones wait until afterward |
| Room | Same seeded stereo impulse, 15 ms predelay, 25/18/8 s low/body/high tails, 4.2 kHz return low-pass and 180 Hz high-pass; all voice paths share the same three modulation clocks |
| Kick | Sine sweep 150→58 Hz in 12 ms, reaching 48 Hz by 45 ms; low-pass 120–160 Hz; 420 ms envelope with 1.5 ms attack; base velocities 0.58/0.52/0.55/0.52 with ±10% variation |
| Kick spacing | Quarter notes normally; half-time for one four-bar group in each twelve-bar cycle when harmony is settled |
| Hats | Six square oscillators at 205/304/370/523/541/800 Hz plus quiet seeded noise; 10 kHz band-pass, 8.5 kHz high-pass; 10/12 kHz low-pass for ghosts/accents |
| Hat dynamics and length | Ghost velocities 0.15–0.28; accents 0.75–1.0; no extra accent gain multiplier; closed 50 ms, open 200 ms |
| Hat choke | Cancel/hold the ringing open-hat gain, exponential ramp to 0.0001 in 12 ms, then stop its oscillators and noise source |
| Hat space | No bell-convolver send; 5% tight 29 ms reflection with 5.5 kHz low-pass; retained dotted-eighth stereo delay, first return 24%, retention 38%, eight bounded repeats |
| Drum windows | 45–90 s, with at least 60 s bare space before another window; entries prefer bass arrivals; alternating exposed-bell cuts and two-bar tapers; cuts ramp all drum and echo gains to zero in 5 ms |
| Drum density | Extra offbeats and skitters become more likely over minor/suspended harmony; 16ths and occasional triplets; 30% of bars have a 1–2 beat hat rest |
| Drum bus | Existing gentle saturation and 1.5:1 compression, −24 dB threshold, 12 dB knee, 15/120 ms attack/release, 0.63 output trim; independent drummer level after processing |

## Bass pivot pool

Offsets are semitones above the current tonal center, modulo 12. Candidates must share at least two upper pitch classes (one for a solo voice), satisfy every spacing rule, and survive the active-tail check. Keeping more common tones receives more weight. Borrowed candidates enter the pool on 14% of pivot opportunities; that is not their final selection probability.

| Pivot | Root | Available chord pitch classes |
| --- | --- | --- |
| Imaj9 | 0 | 0, 2, 4, 7, 11 |
| vi7 / vi9 | 9 | 9, 0, 4, 7 / 9, 0, 4, 7, 11 |
| IVmaj9 | 5 | 5, 7, 9, 0, 4 |
| ii9 | 2 | 2, 4, 5, 9, 0 |
| ♭VImaj9 | 8 | 8, 10, 0, 3, 7 |
| ♭VIImaj9 | 10 | 10, 0, 2, 5, 9 |

## Timing and exports

Musical events and all envelope, choke, filter and delay automation use absolute audio times. The worker's polling timer only fills the lookahead queue. Offline rendering uses the same serialized note parameters and signal graph, with audio-clock suspension to release finished nodes during long renders. Reverb generations reuse the same impulse buffer and are disconnected after their complete tail or scheduled grooming fade. No note, choke or pivot depends on a wall-clock timeout.

The UI still exports 44.1 kHz, 16-bit stereo WAV; those files remain compatible with MP3 encoding. Scores carry the master tempo and voice-generation IDs so replay and export enforce the same overlap rules. Seed reproducibility means the same seed, player roster, duration settings and score version produce the same events. It does not promise bit-identical DSP across different browsers, and MP3 is lossy.

## Format 40 production motion

Format 40 retains format 39's harmony, timing, drum clock, bass, and room impulse. A separate seeded production stream supplies wet drift and hat color. The wet filter follows audible drum windows with 12 s opening / 18 s closing time constants, including mute and removal. A ±250 Hz slow sine overlays an 1850–4250 Hz baseline, bounding the combined response at 1600–4500 Hz. Bells retain format 39’s cutoff and resonance without added macro brightness. The hat center samples a 40–80 s sine at ±8–10%.

Each event serializes the phase clock, room level and target. The renderer uses audio-clock ramps at half-second intervals strictly after each convolver, including already-ringing returns. Dry bell cutoff does not move during a note. The moving wet low-pass Q is −3.1 dB (Web Audio's low/high-pass convention); hat band-pass Q is 0.65. Historical format-39 rendering and recipes remain unchanged. See the README for current listening behavior.
