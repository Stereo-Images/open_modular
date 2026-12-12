# Current main-player checks

Format 39 checks the unified four-voice bell family, audible dry/wet pitch generations, low-register exclusivity, upper spacing, forbidden intervals, returning harmonic cells and opening recollections. Scans cover Short/Long, 1/2/4/8 players, roots 110/121/150/200 Hz, late joins/leaves and a stalled coordinator. Complete export recipes must reproduce the exact serialized score, including its single 86–96 BPM clock and all tail-grooming controls. Saved format-38 score hashes are frozen.

Renderer checks compare live and offline source automation, prove that the inharmonic strike sources stop by 180 ms, exercise open-hat gain cancellation and source stops after a 12 ms choke, and verify that grooming fades the combined dry/wet output to exact zero. Finished reverb generations disconnect; a restrike reuses its existing room bank. Native browser checks export/reload the combined four-voice, bass-pivot and kit fixture twice, allowing at most one 16-bit PCM step between renders, checking headroom and the final tail. The full-performance UI check generates a format-39 score and WAV, reloads the score and exports again.

These automated checks establish scheduling, reproducibility and signal properties, not subjective musical quality. WAV compatibility with MP3 is verified separately by encoding and decoding a rendered native WAV.

## Historical arrangements

Format 33 checks fixed tempo within each window, harmony/register-based entry tempo bands, half-time settled bars, exact triplet subdivisions, kick/hat accent coupling, a stronger gathering cutoff and later accents, unchanged pitched events, historical format-32 recipes, polling independence, and full export/reload. A 96-seed scan across 1/2/4/8 players and 110/121/200 Hz roots remains inside the existing event-density limit. Format 32 verifies unchanged quarter-note kick placement and pitched music, seeded hat swing, historical format-31 recipes, bounded stereo echoes, per-tempo delay timing, and click-free kit cuts. Native PCM checks verify left/right dotted-eighth repeats and the feedback decay. Format 31 checks bass-triggered entries, a bass-free bell-aligned exit, quarter-note kick spacing at each window tempo, seeded profile and tempo changes, solo/stall behavior, unchanged pitched music, historical format-30 recipes, and full export/reload. Format 30 changes only the drum synthesis to 808-style kick and closed/open hats. Regression checks preserve all pitched events and kit attack times, verify full recipes and seed tempos, and exercise real offline rendering, choking, synced delay, and the dry kit exit. Saved format-29 recipes keep their sound. Format 29 selects a stable 78–104 BPM tempo from the performance seed and preserves historical format-28 recipes exactly. The arrangement preserves the format-23 bell and organ events exactly, with selected compatible delayed bass pivots while adding a seeded intermittent kit. Tests check quarter-note spacing, complete Short/Long/Infinite recipes, polling independence, live four-window orchestration, and full WAV export/save/reload/re-export. Historical format checks below remain in the suite.

# Engineering checks

Historical format-26 checks cover the rich-phrase planner. New checks compare defining chord-tone coverage with formats 23 and 25, verify whole-bar harmony at 90 BPM in 4/4, and preserve flexible bell timing. All root settings and ensemble sizes are checked for bounded repetition, no dry bell overlap, upper pitch-class separation, and finite completion. Format 25 remains frozen. Checks cover exact melodic returns over changed harmony and bass, sustained common tones, two-phrase harmonic spans, longer breaths after runs, sparse passages, and a thinner closing recall. Simulations cover every root setting, one/two/four/eight windows, pitch-class separation, the four-strike repetition limit, selective metallic accents, finite endings, joins/leaves, scheduler stalls, and deterministic Short/Long/Infinite exports. Historical format-23 and format-24 scores retain their exact generated data.

Renderer checks compare live and queued export automation, including metallic color, long organ envelopes, and swells. The native format-25 check compares batched rendering against the same score rendered with every event scheduled upfront, across suspension boundaries and sustained notes. Finished nodes disconnect after a settling allowance while the same room continues. Browsers without OfflineAudioContext.suspend use complete upfront scheduling; a unit check compares every planned voice against queued export. The queued/upfront PCM comparison permits four individual 16-bit steps, with total RMS error capped at one step, covering the observed WebKit graph-construction rounding difference. Full-performance browser checks require format 26 and only bell, organ, and bass events, then save/reload/export the generated score.

Historical format-24 checks cover occasional granular returns, exact source recall from the five preceding bells, seeded irregular grains, bounded resource use, and at least two sparse passages plus a two-minute cooldown between appearances. Long simulations include performances with no granular Short passage, window changes, full exports, and scheduler stalls. Granular passages are retained for saved scores and historical recipes, and are not generated by ordinary Play.

Native browser checks prepare and schedule the sampled bells during live playback, cancel both sounding grains and pending preparation on Stop, and replay a granular score whose original source events are outside its capture. Repeated WAV exports check stereo energy, headroom, complete quiet tails, and a maximum difference of three 16-bit PCM units. These tests cover the common granular renderer used by live playback, replay, and export.

Historical chord-block checks cover 1–7 second shared boundaries, 5 ms struck attacks, at most one swelling voice, distinct stereo identities, FM evolution, bounded dry overlap, full room tails, complete seeded exports, and one-click group playback through one audio output. Older conductor tests exercise the retained handoff planner and saved scores. Native browser checks test rendering and controls, not subjective musical quality.

Format-23 checks cover melodic scale motion at every root setting, the four-strike repetition limit, independent melodic and harmonic streams, organ voicing beneath the lead, and the exact 2 dB bell reduction. Short, Long, and Infinite generation remains deterministic, and format-22 scores and recipes retain their old performance. The browser suite also clicks **Generate full performance WAV**, saves its generated score, reloads it, and compares the resulting WAV with a second export through the loaded-score controls.

Run the dependency-free regression suite with Node:

```sh
node --test tests/player.test.cjs
```

To additionally compare live and export oscillator schedules with the pre-hardening implementation:

```sh
OPEN_BASELINE=tests/fixtures/solo-before-hardening.js node --test tests/player.test.cjs
```

The tests use a simulated audio clock, Web Audio nodes, and delayed recorder callbacks. They cover rapid playback changes, pending resume cancellation, mobile background stops, two-hour voice-reference bounds, natural tail cleanup, overlapping recording callbacks, export isolation, export failure recovery, and valid zero seeds. The original-source baseline checks live musical oscillator frequency, detuning, and start/stop times. Matching-export tests compare the current live and offline voice controls, envelopes, stereo trajectories, room impulse, resonator phase origin, and natural endings.

Additional regressions cover stalled scheduler callbacks, pauses in the audio clock, finite-session completion after stalls, WAV headers and original PCM quantization, stereo ordering, bounded transferable chunks, and worker failure recovery. No application dependencies are needed for these tests.

Replay checks cover seed and legacy-filename input, full filename/link round trips,
sample-rate restoration, validation without interrupting playback, URL loading
without autoplay, fresh seeds on Play, clipboard fallback, and pending-resume
cancellation. The main Replay button restarts the latest session independently
of edited controls or Revisit input, including after Stop or a natural ending.
Checks cover its initial disabled state, saved tone/dial/length/export-rate
restoration, Infinite continuation reset, cancellation, and native button wiring.
Reloading clears the latest session; Revisit's Load & play restores saved links
and filenames. Frozen engine-1 score hashes guard a Short fixture
(`d5f9fea7`, 110 Hz) and a Long fixture (`d1a0b62b`, 121 Hz).
These fixtures were generated with commit
`400bde65e914e3419f84d783f54a2dc2d3cf54e8`. Hashes normalize numbers to eight
decimal places to allow last-bit math differences across JavaScript engines.
They verify planned musical data;
native rendering is covered separately by the browser suite, including a page
reload and replay from a downloaded filename. That comparison uses the same
PCM tolerance as repeated exports (at most two 16-bit steps, RMS error below
0.01% of the signal). Future musical or
DSP changes must bump `ENGINE_VERSION`; never reuse an engine version for a
different performance. UI-only changes can retain it.

The sparse interface, musical probabilities, synthesis envelopes, and manual Stop fade are retained. Engine 1 preserves the original ending rules; engine 3 adds the qualified endings described below. Completed voices disconnect after a 100 ms filter-settling allowance. Natural completion releases the bus after the last scheduled voice, filter settling, full impulse response, pre-delay, and a 250 ms return-filter margin. Cleanup uses audio time so browser suspension does not truncate a pending tail. New sessions reset drone timing that belonged to earlier sessions.

If the scheduler resumes after an event's start time has passed, it schedules the next event 50 ms ahead of the current audio clock and keeps the current phrase state. It does not generate missed events. Normal scheduling and clock suspension retain their previous behavior. Export follows the same planned ending as live playback for the selected engine.

WAV encoding runs in a dedicated worker. At most 65,536 frames per channel are copied and transferred in each message; the next chunk is sent only after the worker acknowledges the previous one. The worker builds the final file from Blob parts, preserving the original 16-bit conversion without a full-size WAV ArrayBuffer on the main thread. The full OfflineAudioContext render buffer is still required (roughly 741–806 MB for 35 minutes of rendered audio at 44.1–48 kHz), so long exports remain memory intensive.

## Root Tone dial

The native range input remains the keyboard and screen-reader control, with a
64px outlined dial face inside an 88px touch target. A primary pointer drag moves
one hertz per two vertical CSS pixels (up raises, down lowers), bounded to
110–200 Hz. Pressing does not jump the value. Pointer capture keeps an adjustment
active outside the target; release, cancellation, lost capture, blur, playback,
and disposal end it. Only the enabled dial target disables touch scrolling.
The marker, frequency readout, accessible value text, and saved settings update
together. Existing playback locking and audio generation are unchanged.

Dependency-free tests cover mouse/touch/pen pointer events, bounds, secondary
pointers, persistence, cancellation, disabled playback, and disposal. Browser
regressions cover native keyboard focus/steps, mouse dragging, reload persistence,
and the narrow layout with its lower divider. Simulated pointer events and desktop
browser tests do not establish actual iPhone gesture behavior.

## Native browser checks

```sh
npm ci
npx playwright install --with-deps --only-shell chromium firefox webkit
npm run test:browser
```

The development-only Playwright dependency exercises a local HTTP server in Chromium, Firefox, and WebKit. Browser checks verify both pop-up launcher paths, slider keyboard focus, sound in a decoded MediaRecorder download, immediate Stop/Play, and a complete stereo WAV export through its natural ending with playback interaction during worker encoding. Recording filenames are checked against each browser's actual MIME type. Worker acknowledgements are deliberately delayed in the export check to make that interaction reproducible.

GitHub Actions runs the regression suite with the original baseline and all three browser projects on pushes to `main` and on pull requests. Chromium and Firefox run on Linux with a virtual audio output; WebKit runs on a standard macOS 26 Intel runner, where native recording codecs are available. Linux WebKit does not provide MediaRecorder in the tested build. Workflow permissions are read-only; it does not publish or deploy the site.

## Audio routing investigation

The master gain connects to both `AudioContext.destination` and a `MediaStreamAudioDestinationNode`. That stream feeds the unmuted media bridge as well as live recording. The routing check verifies the shared source, native media playback state, nonzero signal in the stream, and bridge teardown. Its analyser is connected only in the test and does not add another audible output.

For the solo player, this establishes two active output paths at the browser level. It does not measure their physical sum, relative device latency, or AirPlay behavior. The solo routing is retained pending device measurements; muting or removing a path could change perceived level, timbre, and mobile playback behavior. A physical comparison should capture direct-only, bridge-only, and combined output with the same stable test signal and unchanged device volume, then compare level and timing. Those modes are diagnostic experiments, not player controls.

These checks do not audition the music or validate actual browser memory peaks, AirPlay, or iOS hardware behavior. Playwright WebKit is not the Safari application or an iPhone. Device checks should cover audible reverb decay and mobile background/restore behavior before release.

## Disposal and failure recovery

The encoder watchdog resets on each worker reply. Thirty foreground timer checks without progress terminate the worker and allow another export; hidden-tab checks reset the counter. It does not limit total rendering or export duration. Tests cover backgrounding, a stalled worker, continuing progress, and retry without stopping live audio.

Recorder callbacks and buffered chunks are released on completion or failure to start. Empty recordings report no audio; recordings that fail but deliver data retain that partial download and report it as partial.

The instance disposer removes event listeners, stops live audio, clears recorder callbacks, terminates active encoders, and removes the hidden bridge. A native browser test reloads the script twice and checks that controls bind once. A pending offline render cannot be cancelled through this disposer: it may finish computing, but its result is discarded without encoding or downloading. Ordinary Stop and Play do not cancel an independent export.


## Long-export memory accounting

The export renders stereo audio at the session's native sample rate with 32-bit float samples, then encodes 16-bit PCM. The render length is derived from the longest planned voice plus per-voice settling (100 ms), resonator settling (100 ms), the full impulse response (10 seconds), pre-delay (15 ms), and return-filter margin (250 ms). Fixed durations also include the live engine's resolution beyond the selected duration. Infinite schedules only events before 30 minutes and includes their full decay.

For an actual rendered duration `T` seconds and sample rate `R`, render bytes = `ceil(T * R) * 2 * 4`; WAV bytes = `ceil(T * R) * 2 * 2 + 44`. For 35 minutes of rendered audio, this means 740.88 MB of sample data at 44.1 kHz or 806.40 MB at 48 kHz, plus a 370.44 MB or 403.20 MB WAV. The README uses about 35 minutes for Long-export memory planning, not as a hard duration cap; longer performances scale proportionally. These are decimal MB payload sizes, not measured RAM peaks.

The render buffer remains available during encoding while WAV Blob parts accumulate. One stereo input chunk contains up to 524,288 bytes and its encoded PCM contains up to 262,144 bytes. Chunking bounds these transfers, not the total export footprint. Offline synthesis nodes, reverb buffers, live playback, browser internals, and temporary copies add overhead. Long exports remain available with a README memory advisory.

## Shared performance and export

Play captures seed, tone, length, its deterministic ending threshold, and the native sample rate. Short has a 1-minute target; Long chooses a target from 10–30 minutes using a random stream separate from the musical and spatial streams. Engine 1 seeks its tonic after the target; engine 3 can also accept a qualified fifth or sixth around that target. A pure planner retains plain note data for the complete timed performance, or the first 30 minutes for Infinite. Musical choices use the existing live random draw order; stereo choices use a separate stream. Live and offline rendering use the same planned voice parameters and rendering functions. New Play replaces the retained performance; an in-flight export keeps its own reference. Stop and natural cleanup release live audio nodes while retaining the score for export. Disposal clears the score.

Infinite continues with an incremental generator after the retained 30-minute prefix. It does not append later events to the score, so retained history remains bounded. Export never advances that generator. Scheduler-stall offsets belong only to live playback and never mutate the score.

A 50 ms scheduling lead-in gives live nodes a common future origin, avoiding late starts for an opening drone. Export starts at that origin. A common session origin controls master fade, the reverb-send envelope, and resonator LFO phase. The room uses a fixed deterministic impulse seed and the same native sample rate for both renderers. The opening reverb target is scheduled once; repeatedly targeting the same level with the same time constant is unnecessary. Tonic-end eligibility uses the planned event time and the existing lookahead allowance, so it does not depend on callback jitter at the duration threshold. Qualified endings also use planned event times.

Regressions check multiple seeds and durations, full voice modulation/envelopes and panning, room samples and LFO start times, zero seeds, repeat exports after Stop/control changes, exporting during replacement Play, stalls, and bounded Infinite history. Native browser tests compare repeat WAV headers and PCM samples and inspect tail silence. Native DSP summation can round differently: the repeat comparison permits at most two 16-bit PCM steps and requires RMS difference below 0.01% of the signal; it does not require identical file bytes. These establish shared scheduling and repeatable rendering in the tested browser; they do not claim a byte-identical recording of physical device output.


## Moving resonators

The main player now includes three parallel bandpass filters from the existing reverb send into its pre-delay, before convolution. The filtered blend also feeds the master directly, exposing its changing overtones without another trip through reverb. The original reverb send path and direct voices remain connected. Centers are 420, 1050, and 2400 Hz, with Q=3 and a shared gain of 0.18 after summation. Independent sine LFOs move detune by ±480, ±600, and ±420 cents at 0.037, 0.023, and 0.017 Hz. Motion continues across notes and decays; it resets on a new session.

This intentionally colors both the direct and reverberant sound and can raise the overall level. The direct resonated layer follows the existing reverb-send envelope because both outputs share the same bank input; there is no second bank or feedback loop. There is no processing after reverb and no new control. Live and export share the processor construction without consuming their musical random streams. Each live bus owns and stops its three LFOs; offline LFOs stop at render end and disconnect on success or failure. Natural cleanup adds 100 ms for the resonators to settle before the existing reverb tail allowance. Baseline tests compare musical voice parameters and schedules, excluding the added control oscillators; they do not assert identical output audio.

### Note-triggered stereo drift

Each bell strike and bass note starts centered and has a 65% chance of moving toward an independently selected position within ±0.22 pan over its own sounding duration. Otherwise it remains centered. One panner is shared by all FM partials belonging to a bell, so overlapping notes can move independently without splitting a single bell into separate trajectories. The panned output feeds both the direct master and the reverb send, before the resonators and convolution. There is no shared drift timer and no additional delay.

A separate seed-derived random stream controls panning without consuming musical randomness. Live panners and center-level compensation gains are released with their notes, using the existing 100 ms filter-settling allowance, while the shared reverb keeps its tail. Offline panners are disconnected when rendering settles. Equal-power center attenuation is compensated for mono voices; spatial movement may still slightly affect mono downmix level. Regression tests check independent note timing, chance holds, partial grouping, pre-reverb routing, bounded cleanup, and offline disposal. Native browser tests render a note to verify center level and movement through its decay.


### Audio setup failure recovery

Fault-injection tests cover failed convolver allocation and interruption midway
through resonator construction. Failed live starts disconnect their partial graph,
stop stream tracks and started oscillators, and permit another Play. Failed offline
resonator setup stops partial oscillators, preserves live playback, and permits
another export. These checks exercise resource ownership, not actual out-of-memory
recovery: a browser process terminated by the OS cannot run JavaScript cleanup.


## Qualified endings (engine 3)

Engine 1 retains its exact score and export behavior, including the frozen Short
and Long fixtures. Engine 3 adds conditional fifth and major-sixth endings to
finite performances. Engine 2 is reserved for the separate tempo experiment;
the app's release line stays v1.0. Bare seeds and fresh Play use engine 3;
versioned links/filenames preserve their engine, and unversioned legacy filenames
assume engine 1 with a warning about missing settings.

A candidate can be the strike straddling the duration target, at most one nominal
interval or six seconds early (whichever is shorter), or a later strike before
the original tonic fallback. It must return to a pitch among the previous four
bell strikes, arrive by at most two semitones, and retain the same harmonic center
for the last four strikes. Tension must be at most 0.25 for fifths or 0.15 for
sixths, and candidates at an arc climax are rejected. A sixth is major-mode only
and must finish a nontrivial, stepwise excursion to that pitch. History resets
across drone-only passages. New drone attacks are excluded; nominal semitone,
major-seventh and tritone clashes with drone voices (including the full room
tail) are rejected. These are explicit musical heuristics, not a psychoacoustic
model of every FM partial or a promise of a pleasing ending.

The gate consumes no random draws, adds no notes, and changes no voice or timing
before the chosen ending. Both renderers consume that same completed score.
Tests cover the recovered eleven-note sixth-ending contour across nine seeds,
rejection cases, 400 dispersed seeds at three tones across Short and Long,
unchanged Infinite continuation, and live/export controls and tail completion.
Native WAV round trips cover both engines, including reload and restoration
from a full filename. Engine-3 files select the qualified-ending behavior;
engine-1 files preserve the original tonic endings.

# Modular ensemble checks

`node --test tests/modular.test.cjs` covers independent clocks and melodic contours, prominent-pitch compatibility, decay-aware dissonance, common-tone/contrary-motion preferences, prepared downward resolutions, leading-tone resolutions, changing membership/density, separate natural endings, scheduler stalls, bounded score history, score validation, the eight-voice limit, and shared-worker ownership/heartbeat expiry. The modular adapter checks in `tests/player.test.cjs` also cover clock mapping, late-event rejection, replay/export voice equivalence, tail cleanup, and pending-resume cancellation. These are compositional and protocol checks, not judgments of musical quality or browser DSP.

`npx playwright test tests/browser/modular.spec.cjs` exercises the Open launcher's repeated clicks, silent new players, room-preserving links, blocked-popup fallback, and keyboard use. It also covers real shared workers and Web Audio across three windows, root adoption and individual duration choices, closing the first window, score download/reload and native WAV rendering, startup cancellation, suspended audio, isolated rooms, invalid scores, and narrow layouts. The same suite is configured for Chromium, Firefox, and WebKit. A system Chromium can be selected with `OPEN_CHROMIUM_EXECUTABLE=/path/to/chromium` if the Playwright-managed binary is unavailable.

The purposeful-tension checks exercise passing/neighbor departures, held harmony, delayed resolutions, endings, and cancellation. Production checks cover stereo placement and gradual repositioning, complementary brightness, headroom for ringing tails, version-1 compatibility, version-2 validation, and identical replay/export controls. A native WAV check measures left/right attack energy and normalized sample-difference energy for a fixed pair of contrasting bright/dark strikes. This verifies the production mapping in browser DSP; it is not a listening assessment or a claim about perceived brightness for every pitch and room.

The `main` branch is included in the GitHub Actions workflow. The original solo lifecycle, deterministic voice, WAV, and native-browser checks still run alongside these additions.


## Open Modular envelopes and harmonic space

The source is `b6e6acafdf3dfd01612954d8f92e1f6c99583326` on the original Open modular branch. Version 13 allows four distinct upper pitch classes plus automatic bass and quiet organ chords, with extended chord families and passages that thin to two or three upper players. Extra windows rotate through the available places. `tests/envelopes.test.cjs` checks identical event plans from the same seeds and membership history across three tunings and four seeds, including joins, departures, natural endings, and bass entries. It also checks the 40/20/40 envelope distribution, independent attack/decay draws, five-second attack bounds, prominence through delayed peaks, and score validation.

Versions 6–13 record independent bass events as well as the upper notes. Slow attacks use a linear gain rise over 1–5 seconds; bass swells use 3–4 seconds. The long bell curve decays continuously after its peak, and the planner moves the prominence boundary accordingly. Version-6 scores replay their original three-voice compositions; version-5 scores retain their original one-second swell range and halfway decay anchor; versions 1–4 retain the earlier envelopes. Version 8 extends long bell envelopes to 30–60 seconds and the room to 25 seconds, without making strikes wait for those longer tails. Versions 1–7 retain their ten-second room. Frozen version-7 and version-8 scores cover the prior compositions. Version 8 retains its classic 25-second room and bell timbres; version 9 adds spectral shaping and warmer bells. Player regressions check room-cache changes, live/replay/export automation, range endpoints, finite positive exponential targets, zero gain before source shutdown, original-envelope equivalence, unchanged legacy bass rendering, and complete room-tail allowances.

`tests/harmonic-space.test.cjs` checks distinct upper pitch classes, eight-window rotation without starvation, complete outgoing tails, sparse pulse spacing, the rolling limit of 15 bell strikes per minute, bass roots absent from the upper voices, alternative diatonic roots, occasional borrowed roots under open fifths, delayed entries, frozen upper pitches through bass tails, natural-ending ownership, old-score compatibility, and determinism across scheduler polling intervals. A 1,000-case seed/tuning regression ensures joint harmonic planning admits all four upper players. Additional checks verify full major/minor ninths in generated performances, alternative bass roots for a four-note upper voicing, widely spaced sharp elevenths, and sustained thin passages after outgoing reverberation finishes.

Native browser checks render both old and new envelope versions, compare repeated WAV exports across reload, measure five-second rises and continuing long fades, check the bass rise, preserve residual reverb, and confirm final silence. A version-8 render checks sound beyond the former room cutoff, a sustained bell, and repeated quartet strikes overlapping their own decays and bass without PCM clipping. Modular WAV comparisons allow at most two 16-bit steps per sample (four for renders with the version-12-and-later near-DC high-pass filters), with an RMS tolerance of 0.01% of the signal or one PCM step, whichever is larger. This absolute floor accommodates quantization in sparse, quiet scores; even a small rounding difference can exceed a relative-only limit. A simultaneous four-bell/bass major-ninth render checks peak headroom. The browser confirms each player has joined before checking that four hold distinct pitches and the fifth visibly rests, since audio startup can complete out of click order. These are scheduling and DSP checks; they do not replace listening or a physical-device test.

The frozen solo fixture is the unchanged `player.js` from original Open commit `8a2d9c747ce1e31f48753169240c1393a422d028` (MIT licensed). It keeps the original regression comparison runnable in this independent repository without depending on another repository’s Git history. GitHub Actions runs on `main` and pull requests.


## Organ, deep bass, and spectral room

Version 9 lowers the bass floor to 41.2 Hz, derives octave search bounds from each tuning, and adds occasional four- or five-note organ chords to bass events. `tests/organ.test.cjs` checks low-register reachability, chord-defining tones, quiet levels, complete envelopes and room locks, natural-ending ownership, cancellation, recurring entries, and score validation. The organ uses a separate random stream; the existing seed/membership and polling-grid regressions include its events.

Player tests compare live, replay, and offline organ partials, envelopes, phaser rates, room samples, source stop times, and cleanup. They check E1 without a frequency clamp, reduced bell FM and pitch spread, distinct classic/spectral room caches at the same duration, and a falling high-frequency proxy in the spectral tail. The native version-15 WAV check isolates the organ rise and held chord, then overlaps E1 bass and two quartets of long bells. It checks quiet sustain, peak headroom, complete tails, and repeat-export PCM within the existing tolerances. This verifies browser DSP and determinism, not a subjective audition.

Version 10 moves most organ chords into a lower register and halves their gain, while restoring intermediate bell FM depth, pitch spread, and filtering. A dedicated register stream preserves the composition and envelope draws. Regression checks compare a frozen version-9 performance with the new score, verify the lower-register preference across 25 quartets, check bass/organ spacing, and retain exact version-8 and version-9 voice-control and impulse hashes. The current native render uses low organ notes at the new maximum gain, E1 bass, and overlapping quartets to check reproducible export, headroom, and complete tails.

Version 11 adds the organ’s feed-forward 2–8 ms flange, 40% moving low-pass blend, +6 dB reverb-send shelf, and seeded wet-only breath noise. Native renders compare the organ’s energy above 2 kHz against version 10, then check repeat-export PCM, overlap headroom, and final silence. Node checks cover live/replay/export LFOs and noise samples, the 40% filter and 25% flange blends, the absence of a dry noise path, settling time, normal cleanup, and partial-allocation failure cleanup. Frozen version-10 controls and impulse samples protect the preceding mix. These effects do not change the composer or consume its random streams.

Version 12 transposes every sounding instrument by one octave and introduces high-pass filters on each instrument, the reverb send/return, and the final output. Twenty-five frozen version-11 quartet hashes verify that new scores at half the root tuning preserve every event and seeded choice when their pitches are doubled back (frequencies rounded to microhertz for cross-engine comparisons). Range tests cover half-Hz root steps, actual sounding frequencies, and version-specific limits. Player tests compare every carrier, FM modulator, and organ harmonic against the prior octave, verify identical live/replay/export controls and high-pass paths without bypasses, and check complete cleanup. Frozen versions 8–11 keep their voice controls and room samples. The native render checks E0 retention and subsonic attenuation with the browser’s actual filter response, alongside bright organ air, repeatability, overlap headroom, and final silence. Public development version v0.1.0 remains unchanged.

Version 13 restores the previous octave for every instrument while retaining the high-pass filters and organ effects. The same 25 frozen version-11 quartet hashes now match directly at the restored root tuning, preserving timing, harmony, envelopes, and seeded choices. Live/replay/export tests exercise versions 12 and 13 against the same reference to verify the octave relationship and complete filter routing, while a frozen version-12 score, voice-control hash, impulse samples, and filter parameters protect lower-octave saved performances. The native test uses E1 bass and the restored bell/organ register to check filtered fundamentals, organ air, headroom, complete tails, and repeated WAV output. Root controls return to 110–200 Hz in whole-Hz steps.

Version 14 reserves each bell pitch class through its entire dry decay and room tail, and adds deterministic envelope contrast across different players within five seconds. Ninety long simulations include former doubling seeds, multiple tunings, eight-player rotations, endings, and late joins; they assert no overlapping cross-player pitch-class reuse while preserving ongoing activity and harmonic changes. Nearby original and quick-fade gestures cannot match; repeated long-swell shapes have attacks at least one second apart. Distribution and stream-isolation checks protect uniform sampling over the allowed intervals and unchanged musical random draws. New compositions intentionally differ, so the previous exact-composition comparisons are historical fixtures rather than requirements on the new planner. A frozen version-13 score protects all voice controls, room samples, and high-pass settings; the saved version-13 composition retains the earlier organ-register comparison.

Modular live and replay now use one audible Web Audio output, retaining the recording stream without an audible media bridge. The original solo output routes are unchanged. A four-window native check verifies unique first pitches, envelope contrast, the expected number of carrier/modulator starts for each window’s own event, one direct output, and a separate active recording stream. Node checks cover recording and Stop cleanup, and the existing live/replay/export automation checks include score version 14. These graph and scheduling checks cannot establish the cause of a particular physical-device echo without a recording from that device.

WebKit CI runs each harmonic-space test in a fresh browser process, then runs the modular UI suite separately. This isolates long native renders after repeated page crashes when a legacy export followed other renders and a multi-window test in the same browser process. Each export test still repeats its full renders across page reloads and applies the same PCM, envelope, and tail assertions; no test retries or relaxed thresholds are enabled. Multi-window tests explicitly stop playback before disposing a whole test context. Individual active-window closure remains covered by the trio continuity test.


Version 15 replaces coincidence-only pitch changes and independent random rests with a shared harmonic conductor and tail handoffs. `tests/conductor.test.cjs` checks pivot pressure, the single pending reservation, audible handoff timing, reservations for slow peaks, the three-event foreground ceiling, modeled continuity across one/two/four/eight windows, and identical decisions across polling and lookahead sizes. Thirty long performances exercise diatonic slides, exact octave moves, and suspensions resolving at the next own entry. Bass checks cover the peak-relative 10–15 second freeze, subsequent compatible movement, a home-fifth-only borrowed flat-six, its three-minute cooldown, and compatibility with sustaining organ notes. The ordinary two-player seed 66 exercises a borrowed entry.

The old coincidence-only tests are replaced by these new composition requirements; clock phase, membership, endings, score limits, full-tail pitch ownership, and envelope-contrast regressions remain. A saved version-14 score protects that composition's literal replay data. Renderer checks include version 15 in live/replay/export automation comparisons, and the native organ/E1/headroom export now includes version-15 original, long-swell, and quick-fade bells. The fourth live window may wait for a foreground slot, so its first-entry browser assertion allows 30 seconds. Public version remains v0.1.0.


Format 38 uses `tests/harmonic.test.cjs` for distinct Short/Long tonal routes, common-tone modulation bridges, expanded sparse registers, roster changes, deterministic full export, four-repeat limits and exact historical score hashes. It also verifies that one bell identity persists within each section, that only bounded touch variation occurs on each strike, and that the coda restores the opening identity. Player checks compare live/replay/offline FM automation. Native Chromium checks exercise section colors, score reload, real stereo WAV output, complete quiet tails and repeated PCM within one 16-bit step. These checks establish reproducibility and audio integrity, not an aesthetic listening judgment.

Format-40 filter motion is covered by `motion.test.cjs`, live/offline automation comparisons, and native repeat-export tests. The compatibility checks compare the historical planners exactly against `fixtures/core-before-filter-motion.cjs`, copied unchanged from commit `d8e642f0437ab5fcfd3b5b37a685dd11ac18e763`. Both run in the same JavaScript runtime: Node 22 and 24 can produce last-bit differences in transcendental functions, making cross-runtime JSON hashes unsuitable. No tolerance is applied to the same-runtime score comparisons.

Format 41 reference tests compare pitched notes, timbres and timing directly with the retained format-35 planner. They scan root tunings and seeds for the 415.3 Hz ceiling and four-repeat limit, verify organ support and 110–130 BPM windows, compare live/worker scores, and check live/offline wet-only motion.

Format 42 adds bounded Short/Long durations including tails, repeated four-chord paths, iteration-specific FM colors, rare snare, and native live/offline audio parity using the reference bell filter. Historical format 41 checks remain.

Format 43 deepens and darkens the kick body while separating its brief transient. Tests retain the format-42 kick unchanged and verify the new pitch descent, filtered body and bounded attack.

Format 44 brings the kick forward by 4 dB before kit processing, adds a body shoulder and strengthens its brief attack. Saved format-43 kicks retain their earlier envelope and level.


Format 45 restores the drums to the foreground and locks the warm study to a shared clock. `foreground-study.test.cjs` checks the reference bell attack and register, four-repeat limit, recurring chord paths and remembered returns across seeds, study lengths, roots and rosters. It verifies pitched attacks on beats/eighth-note offbeats, drum attacks on exact sixteenths, delayed bass alignment, tempo transitions, continuous quarter-note kicks, bounded hat/ride phrases, optional drums, worker/live parity, strict motion validation and the 480-event rolling-minute limit. Historical format-44 tests retain the prior timing and sound.

Renderer checks cover independent dry gains, unchanged echo gains, compressor removal, ride synthesis, short imported envelopes, mute/cut behavior, cleanup and live/offline parity. Native browser tests compare drum energy with format 44, verify silent mute tails including ride, and check repeatable full-room WAV output without clipping. These are signal and reproducibility checks, not a listening judgment.


Format 46 changes only the kick renderer. Full-score comparisons verify that every note, drum event, chord return and grid position remains identical to format 45. Tests verify the darker body filter, bounded damping envelope, unchanged transient branch, normal/short-note cancellation, live/offline parity and full-performance worker parity. Native exports compare body energy and attack-to-body contrast, retain silence after mute, and check deterministic WAV output with complete tails. Saved format-45 scores retain their earlier kick.

Format 47 checks exercise three stationary harmonic climates across every integer root setting, sparse sus2 voice limits, audible modal and borrowed tones, ninths in fuller voicings, varied dwell and bass inversions, beat alignment, bounded durations, and opening-figure returns over the current harmony. Live and worker exports agree for all three routes with and without the drummer. Historical formats 44–46 are compared with the prior committed planner; format 47 retains the muted-kick renderer and receives native replay/export coverage.

Format 48 checks the continuous quiet organ bed, sparse-chord limits, longer crossfades, restrained level lift, seeded bell strike shading and wetter placement. Long has exactly two drum windows; its final groove continues through recollection on a shared clock and loses kick, snare and hat density before the coda. Tests retain pitch and repeat limits, duration bounds, repeating harmony and worker/live parity. Audio checks verify the static 10% bell-filter reduction, flat response, unchanged FM and kick transient, deterministic native export and complete tails. Format-47 previews are compared with their committed planner and remain replayable. Browser checks allow variable chord density and verify recovery when the audio host closes.


Format 49 restores rootless organ voicing and original articulation across all three routes. Tests compare the first two seed-42 pitch sets and organ controls directly with the format-35 reference planner, exercise every root setting, density changes before voice leading, modal/borrowed tones, repeated chord order and FM colors, four-repeat limits, shared beat timing, bounded durations, closing drum dissolution, membership changes and worker/live parity. Format-48 scores are compared exactly with the previous committed planner. Renderer and native browser checks cover wet-only motion, original organ envelopes, muted kick, reproducible WAV output and complete tails. Later bell checks retain the opening identity and peak FM limit, avoid sparse-voice gain jumps, preserve seed-to-seed variation, and verify a static 1.4 kHz cutoff ceiling and 0.9 FM-index cap. The attachment’s opening was checked by pitch/timing analysis and cross-correlation with a reconstructed reference render; these checks do not claim an aesthetic listening judgment.


Format 50 replaces the late metallic bell variations with a single harmonic bell and a continuously decreasing FM envelope. The complete arrangements are compared with the committed format-49 planner, including all non-bell voices, pitches, timing and level. Tests cover later sections, rotating players, all harmonic routes, Short/Long, multiple roots, live/worker parity and polling. Renderer checks enforce the 2:1 modulation ratio, 0.45 depth, static 1.05 kHz ceiling and absence of renewed FM swells even with imported high-depth fields. The native fixture comes from the second half of Long, and checks replay/export reproducibility and complete tails. These checks establish the signal change, not subjective listening quality.


Format 51 restores the complete format-49 bell sound and removes only the ride cymbal. Format-51 scores must equal validated format-49 scores with ride events removed, across all routes, Short/Long, different roots and rosters, polling, live/export recipes and membership changes. Saved format-50 gentle-bell scores remain unchanged. Renderer checks compare the restored voices with format 49, and native export/reload checks use a passage from the second half. The current score validator rejects ride events.

Format 52 retains the same no-ride score events and lowers closed and open hi-hats, including their echoes, to 70% of their previous level. The existing current-playback, ordinary-Play and native-export checks exercise format 52; historical format-51 replay retains its previous mix.

Format 53 adds a Long-only organ expansion across the second rhythmic stretch. Tests compare all original score events with format 52, check the unchanged opening and return at the close, and exercise live/offline parity and repeatable native rendering of a late passage.

Format 54 adds one three-tap muted snare pickup before the second Long drum window. Checks verify its timing, rising levels, absence in Short and drummer-free performances, preservation of all prior events, polling consistency, ordinary Play, worker exports, live/offline playback and repeatable native audio.

Format 55 varies a few hi-hat bars inside the second Long groove. The tests compare the three harmonic routes to format 54, check the sixteenth-note grid, open-hat closures, closed figures and six-hit ceiling, and preserve the prior Luminous score hash. They also cover Short, drummer-free scores, polling, ordinary Play, export, and live and offline playback.
