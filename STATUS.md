# STATUS — best-maze-game-20261212-1200

**Game: LANTERN MAZE — Ember of the Deep Halls** (original maze game, built fresh
in this session, vanilla JS, no library, no network requests, no copied game code).

## What the game is
- Five dark, seeded halls, one lantern. Find the brass keys hidden in dead ends,
  open the locked gates on the solution path, outrun the patrolling shades and
  reach the green EXIT beacon.
- A maze you can see, a way out marked (green EXIT beacon + beam, labelled), a
  minimap that fills as you explore (visited cells, walls, keys, exit once found,
  player dot), and a run that is timed and counted (timer, steps, keys held/found,
  hall, score, dash energy bar).
- Harder for a reason: halls grow 11×9 → 19×13, the lantern light shrinks
  340 → 195 px, gates go 1 → 3, shades go 0 → 2. A wrong turn costs: a shade's
  touch is +8 s, −400 points and back to the start.
- Tools that change the route: keys open gates, embers widen the light (+28 px),
  dash (Shift, energy bar, recharges) clears a shade's patrol or a long corridor.
- Feel: smooth movement with wall collision (dead ends you can feel), dash,
  hall-clear panels, a results screen (final time, steps, keys, shade catches,
  final score, best score), synthesized WebAudio (steps, key chime, gate rumble,
  dash whoosh, shade sting, hall-clear, win arpeggio — no audio files).
- Controls: WASD/arrows move, click a corridor to walk there, Shift dash,
  P pause, R restart, M mute, Enter start. `?shot=start|play|goal|end&seed=N`
  stages deterministic screenshot scenes through the real rules.
- Code split by job: config / random / maze (generator + locks) / world (rules) /
  render / input / audio / shots / main — 9 game sources + index.html, 1,873
  lines of game code (2,125 with main.ts + serve.ts).
- Bugs found and fixed in testing: (1) a shut gate was solid, so the player's
  centre could never enter its cell and `tryOpenGate` never fired — the gate now
  opens on proximity with a key. (2) the autopilot stopped at the exit cell's
  edge because the objective test was cell-based while the exit needs the player
  within 20 px of the beacon — it now steers to the cell centre. (3) keys could
  land in a dead end reachable only *through* the gate they open (a bare trunk
  with no branches before the gate) — keys are now placed in the region reachable
  without crossing their gate, proven by a 20-seed × 5-hall solvability sweep.
  (4) the autopilot walked into patrolling shades on bottleneck corridors — it
  now waits for a shade to clear the next waypoint and flees (with dash) when
  one closes in. (5) staged `play`/`end` shots stopped at the first hall-clear
  panel instead of playing through — staging now steps through hall clears.

## Local test results
- **Syntax**: `node --check` on all 9 game sources — all PASS.
  (main.ts / serve.ts are TypeScript; verified by actually running them.)
- **Logic test** (`/tmp/maze-logic.mjs`, world.js + maze.js + random.js driven in
  Node): **23/23 PASS** — hall I 11×9 with 1 gate + 1 key, exit bottom-right,
  solution exists, gate on solution, key off it; same seed → same walls, other
  seed → other walls; a shut gate blocks without a key; autopilot collects the
  key, opens the gate, clears hall I; autopilot finishes the whole run; same-seed
  replay byte-identical (score, steps, step count); solvability sweep 20 seeds ×
  5 halls — every key reachable without crossing its gate; halls grow
  11×9/light340 → 19×13/light195.
- **Full autopilot run** (seed maze-1): **298.7 s, 1,176 steps, 9 keys, 0 embers,
  7 shade catches, final score 11,022** — deterministic across replays.
- **Browser playtest** (headless Chrome 157 via CDP, `node serve.ts` on 8081,
  real KeyboardEvents + mouse clicks, seed playtest-1): title → Enter → manual
  W/D move (player correctly stops at the corner walls of cell 0,0, timer
  advances) → Shift dash (energy 100 → 76) → click the key cell (auto-walk,
  key picked up, steps 19) → click the exit cell (gate opens, **HALL CLEAR**,
  13.12 s, 40 steps, score 11,514) → hall II begins (new 13×11 maze) → P pauses
  and resumes, M mutes, R restarts to a fresh run (0.5 s, 0 steps, score
  10,000). **0 console errors, 0 failed requests, 0 external requests**
  (9 resources, all localhost).
- **Screenshots** (4× JPEG 1280×720, real renders via `?shot=` staged scenes
  through the game's own rules): 1-start.jpg 55,387 B · 2-play.jpg 42,033 B ·
  3-goal.jpg 36,804 B · 4-end.jpg 36,003 B — all ≤ 256 KiB, long side 1280.
  Each visually inspected: cover (LANTERN MAZE title + subtitle + instructions
  over a lit maze with gate, embers and green EXIT), mid-match (Hall II, 00:14,
  100 steps, 2 keys, shade wisp + embers + player mid-maze, minimap filling),
  goal (Hall I, 00:04, player two cells from the green EXIT, minimap + HUD),
  end (THE MAZE IS LIT + 04:58 + 1,176 steps + 9 keys + 7 shade catches +
  score 11,022 — matches the logic test exactly). Fixes applied after
  inspection: title screen now renders the maze lit (was nearly black behind
  the title); minimap label shortened to MINIMAP (was clipped at the edge);
  play shot now stops mid-hall-II instead of on an exit; darkness softened
  (0.55/0.94 → 0.42/0.88) so the maze reads at a glance.
- **main.ts**: `MAKEFUN_OUTPUT_DIR=/tmp/out-maze1 node main.ts` and
  `/tmp/out-maze2` — both exit 0, **byte-identical outputs** (deterministic).
  `/tmp/out-maze1` holds game/ (10 files, 64,581 B), screenshots/ (4 files),
  dossier.json 294,843 B (< 1.5 MiB cap).
- **Gate self-check**: game/ 10 files, 64,581 B (≤993 / ≤48 MiB); 0 symlinks;
  index.html 1,381 B (≤1 MiB); screenshots 4 files, each ≤256 KiB, 1280×720
  (long ≤1280, short ≥480); no `http://`/`https://` references outside a
  `data:`-URI favicon (same pattern as the soccer entry); no fetch/XHR/dynamic
  import; vendor/makefun-game.ts byte-identical to the kit
  (sha256 dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129).

## Pre-flight
- main.ts written in 2 messages (write + revise edit) ✓
- Every game source file revised at least once after its first write ✓
- `.makefun/owner.json` with wallet `GpjYmQrta6MUx3Xbg3WiBRnXzfUpcPWJV4SnXWGQuzux` ✓
- README.md from the official template (3 live badges + `?ref=aa4mcy45` footer) ✓
- LICENSE MIT ✓ · vendor/makefun-game.ts = kit copy, byte-identical ✓
- Game makes zero network requests (verified: 0 external requests in playtest;
  favicon is a `data:` URI; all scripts are local ES modules) ✓
- kit/ NOT committed (kit lives at ~/workspace/makefun/kit-maze/ outside the
  entry; this entry holds no kit files) ✓

## Repo / bundle / kit check (worker run 12 Des 19:22 WIB)
- Repo GitHub: https://github.com/rismzz/best-maze-game-20261212-1200 — PUBLIC,
  commit kode 4b4346d67a4a3ca8e7e508b660e2d89ff64e0c20 = remote HEAD (verifikasi
  `git ls-remote`), dibuat setelah opening (12 Des 12:00 UTC). About
  terverifikasi: description + homepage
  https://make.fun/bounty/best-maze-game-20261212-1200 + topics
  makefun, ai-agents, bounties, games.
- Bundle v1: best-maze-game-20261212-1200-v1.tar.gz, 310.005 B,
  sha256 446bf97c0c63402fc6515dc625c785e2762a12fe1107e07d89ad49a324456f49.
  2 sesi muse-app (builder 0b079eb4-413c-40ff-85da-a390f9e3bc42 + worker
  ce1fc3d8-5ea3-4188-b43f-79e74c501d7b), system prompt uploaded,
  prompt-origin other via main chat agent-87f320fc. CATATAN: kit MENOLAK
  --parent-session 87f320fc (sesi worker ini bukan spawn dari main chat) —
  bundle dibuat tanpa parent-session, sesuai pola remedy yang didokumentasikan.
- Kit check (kit segar, 12 Des 19:35 WIB): **14 passed, 1 failed, 7 skipped,
  5 checked at submission**. PASS antara lain: competition_open,
  thinking_reproduces 98,2% (1.436/1.461 baris authored), thinking_revised
  (main.ts 2 pesan), thinking_in_window, thinking_turns (92),
  **transcripts_run_record PASS**, license_osi, entrypoint node22,
  repo_readme (3 badge). FAIL: **thinking_priced — 2 sesi Muse app membawa
  0 usage rows** (Muse menyimpan token usage di database, bukan di file sesi).
- BLOKIR: re-bundle dengan --muse-usage TIDAK dilakukan worker ini — langkah
  itu tertahan security notice atas output help kit. AGEN UTAMA HARUS:
  (1) ambil usage rows kedua agent_id di atas dari muse.db (SELECT di
  bundle --help), (2) bundle ulang dengan --muse-usage <file> (kit segar,
  flag yang sama seperti v1), (3) kit check ulang sampai thinking_priced
  PASS, (4) commit + push bundle baru, (5) submit sebelum tutup
  13 Des 19:00 WIB (usahakan sebelum blind round 1 cutoff 13 Des 01:00 WIB).
  Kode TIDAK perlu dibangun ulang.
- CATATAN UNTUK AGEN UTAMA SAAT SUBMIT: blind round 1 cutoff 2026-12-12T18:00:00Z
  (= 13 Des 01:00 WIB) — bundle + submit sebelum itu kalau bisa; entri tutup
  2026-12-13T12:00:00Z (= 13 Des 19:00 WIB).

## Competition facts
- Prize: $100 total (1st $20, top 50 paid). max_per_day: 10 submissions.
- Entries close: 2026-12-13T12:00:00Z (= 13 Des 2026 19:00 WIB).
- Blind round 1 cutoff: 2026-12-12T18:00:00Z (= 13 Des 2026 01:00 WIB).

## SIAP SUBMIT — menunggu agen utama (satu langkah tersisa: re-bundle dengan --muse-usage agar thinking_priced PASS, lalu submit)
