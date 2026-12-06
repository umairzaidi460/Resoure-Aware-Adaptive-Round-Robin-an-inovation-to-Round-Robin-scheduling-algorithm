# RA-ARR — Final semester prototype (Phases 7–8)
Resource-Aware Adaptive Round Robin: a local, single-CPU scheduling simulator and a read-only Linux observatory.

## Installation on Debian / Linux
Requires Python 3, g++ with C++17 support, a modern browser and unzip. No pip/npm packages, online services or paid libraries. Stop any running RA-ARR server with Ctrl+C. Back up your current project before extracting this complete source distribution; it intentionally replaces files of the same name, including the unchanged Phase 5.3 API source. Custom edits are not preserved automatically.

```bash
cd ~
cp -a RA-ARR "RA-ARR-backup-$(date +%Y%m%d-%H%M%S)"
unzip -o ~/Downloads/RA-ARR-Final.zip -d ~/RA-ARR
cd ~/RA-ARR
g++ -std=c++17 -O2 engine/api.cpp -o engine/scheduler_api
python3 server.py
```
Open `http://127.0.0.1:8000` in Chrome and hard-refresh (Ctrl+Shift+R). Use F11 for fullscreen. Stop the server with Ctrl+C. The server binds to loopback only. Do not expose it to a network. If installed fresh, omit the backup step and create the target directory if needed. Older CLI programs are included for historical reference; the web app uses api.cpp and not those CLI binaries.

## Demonstration flow
1. Pull lamp cord, initialize the breathing processor, enter laboratory.
2. Click **Live machine monitor**. Wait for at least two samples. CPU utilization is measured from /proc/stat deltas; RAM used is MemTotal minus MemAvailable; process memory uses VmRSS. PSI reads /proc/pressure when available; N/A is valid. Pause or close to stop requests. Sampling is approximately every two seconds while visible. Close before using Focus mode.
3. Choose **Memory release demo**, activate factory, select RA-ARR V3. Seek to t=7: P2's one remaining unit enables predicted memory release; t=8: P2 finishes and P3 is admitted. For **Early preemption demo**, at t=2 Compiler is interrupted for Editor in V2/V3. **Quantum demo** shows recalculated quanta. **Heavy workload** illustrates responsiveness under contention.
4. Play/pause/step/replay/seek or select another policy. Character motion follows the C++ event timeline, not actual live Linux processes.
5. View comparison results. Choose a metric for the chart; compare V3 with ARR. Export summary CSV or full JSON with timeline and per-process metrics. The context-switch cost slider is only a sensitivity estimate, not a new scheduling run.

## Testing
Run `python3 tests/smoke_test.py` after compilation (server need not be running). Run `python3 tests/benchmark.py --seed 734021 --rr-quantum 3 --output benchmark-independent.json` for the 400-workload final evaluation. The original two benchmark files and final evaluation are retained in tests/results. For a shorter run: `python3 tests/benchmark.py --per-category 5`. Do not compare different inputs as if they were controlled experiments. Interactive flag is user-supplied. No hardware scheduler is installed, modified, or controlled.

## Files
- engine/api.cpp: five simulation policies and JSON output (byte-identical to Phase 5.3).
- server.py: local HTTP API, validation, and telemetry endpoint.
- monitor.py: Linux /proc reader, no root privileges needed.
- frontend/: introduction, configuration, factory, observatory and results.
- tests/: reproducible workload benchmark, smoke test, and raw data.
- docs/PROJECT_NOTES.md: architecture, algorithm, methods, limits, demonstration and viva notes.
