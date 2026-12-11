# Harmonic and bell variation

New performances use format 38. The original Open reference is its [FM planner and selective beating rule](https://github.com/Stereo-Images/open/blob/58988323288c5c99b103f7beeacef04a63be7872/player.js#L3230). That source is read-only; the solo engine and historical Modular formats retain their sound.

## Harmonic journeys

The seed chooses a first neighboring center a fourth or fifth above home. Write that offset as `d` (5 or 7 semitones); `other` is the other neighbor. Centers are pitch classes relative to the root control. Each uses a major scale with major/minor seventh/ninth, sixth/ninth and suspended-ninth chords. No diminished, altered-dominant or chromatic cluster vocabulary is added.

| Duration | Tonal route through the existing form | Harmonic pacing |
| --- | --- | --- |
| Short | Opening at home; groove starts at home and moves to `d` after 40%; open space stays at `d`; coda returns home | Usually 2–3 bell blocks per chord |
| Long | Opening at home with relative-minor emphasis; first groove visits `d`, then `2d mod 12`; open space returns to `d`; main groove moves through home and `other`; recollection, return and coda come home | Usually 3–5 bell blocks per chord |

Long therefore visits home, both immediate neighbors and one further fifth-related center. The same seed produces different harmony, melody, block timing and voicings in the two durations. A seeded progression is selected for each chapter; it cycles through contrasting roots rather than selecting the same few supports by common-tone weight alone.

Short progression families are `Imaj9–vi7–IVmaj9–ii9–I6/9`, `I6/9–IV6/9–ii7–vi9–Imaj9`, and `Imaj7–ii9–IVmaj9–V9sus4–I6/9`. Long families are `vi9–IVmaj9–ii7–Imaj9–iii7–IV6/9`, `vi7–ii9–IVmaj7–I6/9–iii7–vi9`, and `vi9–Imaj9–IV6/9–ii7–V9sus4–Imaj7`. Phrases can start at a different point to emphasize major or relative minor. Chords that cannot fit the available register are skipped; exact successive chord repeats are avoided.

At a key change, a bridge chord uses only pitches shared by both scales. Preference goes to chords sharing the current upper bell pitch and more of the previous chord. Its melodic scale also excludes the changed scale tone. The bridge holds for at least a seeded 12–18 seconds before ordinary changes resume, unless a form boundary or membership change requires another voicing. Delayed bass substitutions are disabled during bridges. Ordinary IVmaj9/vi7 bass substitutions transpose with the current key and retain their upper-note compatibility check.

Upper pitch classes remain distinct; supporting organs avoid semitone clusters and stay at least three semitones below the bell. Full voicings use the 220–415.30 Hz bell range. Sparse Short passages can reach 165 Hz; sparse Long passages can reach 110 Hz, with a 330 Hz ceiling before the coda. The bell exposing the first drum cut is drawn from 300–415.30 Hz. Recollections preserve the actual opening pitches. Bass and organ levels, drum synthesis, window form, 110–130 BPM clocks, delay and drummer level control are unchanged.

## Bell colors by section

The seed selects a bell identity for each section. Its carrier count, relative weights, FM ratio, base depth, cutoff relative to pitch, envelope character, FM curve and stereo drift are held through that section, even when the lead moves between player windows. The coda uses the opening identity again. Section identity is serialized as `production.bellSectionSeed`; it is independent of individual event seeds and does not consume harmonic or drum randomness.

| Section | Short | Long |
| --- | --- | --- |
| Opening | Rounded bell | Warm swelled bell |
| First groove | Warm struck bell | Rounded bell |
| Open space | Clear metallic bell | Clear metallic bell |
| Main groove | — | A different metallic bell |
| Recollection | — | A different warm swelled bell |
| Groove return | — | A different rounded bell |
| Coda | Opening bell returns | Opening bell returns |

A new identity can alter the ratio, voice count and internal FM motion even when it shares a broad family with another section. Each seed selects different parameters within these families. Longer notes in a swelled section bloom slowly; notes shorter than four seconds keep the same spectral identity with a soft struck envelope. The first drum cut exposes a clear metallic bell.

| Section parameter | Format 38 range |
| --- | --- |
| FM carriers | 2 or 3, individually weighted 0.15–1.0, normalized together |
| Warm modulator ratio | 2:1 or 3:1, ±0.02 |
| Rounded/metallic ratio | 1.5–4.0:1 |
| Warm base depth | 0.7–1.5 |
| Rounded base depth | 1.0–2.8 |
| Metallic base depth | 1.6–3.9 |
| Carrier detuning | Section spread 0.3–1.8 Hz; each carrier has a fixed offset within ±spread |
| Low-pass cutoff | Warm 2.4–3.8× fundamental; rounded 3.0–5.2×; metallic 4.5–7.5×; hard cap 6 kHz |
| Clear attack | 5–12 ms |
| Rounded attack | 12–55 ms |
| Warm struck attack | 60–120 ms |
| Swell attack | 1–3 s, capped at 44% of note duration; only notes of at least 4 s swell |
| Base body | Warm 32–64% of peak; other families 32–54% |
| Base release | 300–650 ms, with final release capped at 23% of note duration |
| Base strike level | 0.9–1.0× previous level; an extra 0.9× trim for metallic sections |
| Base stereo drift | Up to ±0.12 from the player's start, final position clamped to ±0.6 |

Small variations in touch remain within a section: FM depth ±2%, amplitude body ±3%, level ±6%, release ±20 ms, carrier detuning ±0.08 Hz and stereo drift ±0.015. Carrier count, relative weights, cutoff multiplier and the FM gesture do not randomly switch on each note. The spectral safety adjustment described below may respond to fundamental frequency.

FM motion belongs to the section too. Fast decays turn at 4–12% and 22–40% of note duration, ending at 0.003–0.01 of the base index. A returning crest uses those times with a 0.55–0.95 secondary level and 0.01–0.04 endpoint. Blooming curves turn at 20–32% and 68–80%, ending at 0.01–0.05. Parameters are selected once per identity; time scales with each note's duration. All exponential ramps remain positive; amplitude begins and ends at zero.

The selective rule from Open checks prominent FM layers for a 12–45 Hz gap between carrier and reflected first sideband when index/ratio is at least 1.2. It moves that ratio close to 2:1, keeps prominent layers within a 6 Hz gap and caps base index/ratio at 1.2 before the small touch variation. This targets that particular roughness pattern, not every possible beating interaction. The room remains 25/18/8 seconds by frequency band.

Saved format-37 arrangements and their synthesis are unchanged. Format 38 requires serialized section identity and strike color and validates the new attack/FM ranges. Full-performance recipes select the new planner explicitly; older recipes keep their own planners. Tests check tonal routes, shared-scale bridges, register/roster changes, pitch-class separation, repetition limits, consistent section timbres, exact historical score hashes, live/replay/export automation and native WAV output.
