RA-ARR / Phase 6 — Process Factory

Requires a functioning Phase 5.3 installation (five-policy C++ API and Python server).
Only frontend/index.html, frontend/style.css and frontend/app.js are replaced.
No compiler, Python package, or other installation is required.

Stop the existing server with Ctrl+C, then:
  cd ~/RA-ARR
  cp -a frontend "frontend-backup-$(date +%Y%m%d-%H%M%S)"
  unzip -o ~/Downloads/RA-ARR-Phase6.zip -d ~/RA-ARR
  python3 server.py
Open http://127.0.0.1:8000 in Chrome; use Ctrl+Shift+R to refresh.

Features: expanded industrial scene, animated intake gate/claw on arrivals,
reactor illumination, character movement/hops/foot animation, completion portal
and celebration, focus mode, proportional RAM allocation, event log, timeline
seek, and live quantum summary above the factory. The full decision inspector
and comparison results remain available. Five scheduling algorithms unchanged.
Event log shows recent events since the last seek/reset; it is not a permanent trace.
Animations are cosmetic and use actual C++ state and timing; they do not consume
additional simulated CPU time. Memory visualization is a simulated allocation
model, not real Linux physical memory. No audio or external graphical assets.

Verification: Chromium isolated UI testing with a test bridge using the actual
compiled Phase 5.3 engine and Python dataset validation. Direct localhost browser
navigation is blocked in the test environment. Tests: intro, five policies,
V3 release at t=7/8, RAM state, all jobs completion, play/pause/replay, results,
early preemption, heavy workload, idle intervals, custom names. Local HTTP
installation still requires verification on your machine.
