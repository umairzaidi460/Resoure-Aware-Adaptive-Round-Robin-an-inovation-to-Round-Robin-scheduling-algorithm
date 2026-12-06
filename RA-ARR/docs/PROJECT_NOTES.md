# Project technical notes and viva preparation
## Problem and objective
A resource-constrained computer can become unresponsive when long CPU-intensive and memory-intensive workloads compete with short interactive tasks. We study whether a Round Robin variant using known simulated remaining CPU demand, resident memory and admission pressure can reduce first-response delays while retaining fairness and limiting scheduling overhead. The motivating situation is not proof that this scheduler would fix emulator freezes; I/O, memory pressure, graphics and other factors may dominate real-world behavior.

## Architecture
Browser (HTML/CSS/SVG/JS) → local Python HTTP server → C++17 executable → JSON simulation result → animated factory and analytics. In a separate path, the browser polls a read-only Python /proc monitor. Linux measurements are displayed separately and are not fed into the simulator. All algorithms share the same FIFO memory admission rule; processes occupy their declared memory until completion, including while running. The engine handles arrivals, dispatches, requeues, early preemption, completion and RAM admission. The factory is playback of the calculated events, not a second scheduler.

## Algorithm evolution
- RR: fixed time quantum, FIFO ready queue.
- ARR: base quantum = clamp(floor(mean remaining burst of ready jobs), 1, 5), FIFO selection.
- RA-ARR V1: V1 uses the same base, considers aging (8 ready-wait units), detects congestion if deferred queue is nonempty, RAM is at least 80% allocated, or at least three jobs are ready; interactive preference under congestion, interactive cap 2.
- RA-ARR V2: dynamic upper limit `max(2,12-min(6,2*(ready_count-1))-floor(4*used/capacity)-min(3,deferred_count))`; base = clamp(floor(mean remaining burst), 1, limit). Select aged job (12 units since entering ready queue), else interactive first response, else interactive preference, else FIFO. Equal priorities preserve FIFO. Competing interactive jobs capped at 4 unless aging. Guarded early preemption only for a newly admitted interactive process needing first CPU service while a noninteractive, non-aged process runs.
- RA-ARR V3: retain V2; if deferred jobs exist and current priority is not aging or first response, examine ready jobs that can finish within `min(4,limit)`. Predict FIFO prefix that fits after their RAM is freed. Select maximum predicted admissions / remaining CPU time; ties favor shorter remaining time then FIFO. Give that job its remaining burst as quantum. If no useful release, follow V2. Prediction may be interrupted by early preemption; it is not a guarantee.

These are chosen heuristic policies, not proven globally optimal algorithms. Aging refers to ready wait, not time outside RAM. The ready queue is not all of RAM, and deferred jobs are not I/O-blocked jobs. Linux processes do not supply future exact CPU burst lengths; real scheduling would need estimation and an actual kernel integration.

## Metrics
- TAT = CT − AT. WT = TAT − BT (includes RAM admission delay in this simplified no-I/O model). RT = first CPU start − AT. Admission delay = RAM admission − AT. Interactive response averages RT only among marked interactive processes; N/A when none exist.
- CPU utilization = busy time / elapsed × 100 (zero switch overhead). Dispatches count all execution slices, switches count changes between different running processes excluding idle transitions. Peak RAM is simulated memory allocation, not live memory pressure.
- Overhead sensitivity estimate = elapsed + switches × assumed per-switch cost. This is a post-hoc estimate, not a schedule that models arrival/admission timing with overhead.

## Final independent-seed experiment
Seed 734021, fixed RR quantum 3, 400 generated workloads, eight categories × 50 each. Each workload runs all five algorithms; 2,000 policy simulations passed invariant checks. This seed was not used in the previous two reported benchmark sets. It is additional synthetic validation, not a hardware benchmark or an exhaustive held-out study. Means are per-workload means; interactive means omit workloads without interactive jobs. Raw records in tests/results/benchmark-final-seed734021.json.

| Metric | RR | ARR | V1 | V2 | V3 |
|---|---:|---:|---:|---:|---:|
| Average waiting | 96.82 | 96.67 | 97.74 | 94.87 | 94.08 |
| Average turnaround | 116.52 | 116.37 | 117.43 | 114.57 | 113.77 |
| Average response | 52.95 | 56.07 | 55.07 | 50.89 | 49.68 |
| Interactive response | 55.24 | 58.44 | 55.30 | 48.92 | 47.89 |
| Admission delay | 47.15 | 47.11 | 47.92 | 45.69 | 44.34 |
| Process switches | 61.55 | 40.15 | 51.67 | 64.91 | 63.39 |
| CPU dispatches | 72.33 | 46.53 | 61.53 | 73.86 | 73.68 |
| Total elapsed | 206.91 | 206.91 | 206.91 | 206.91 | 206.91 |

Interpretation: V3 improves the mean interactive response by about 18.1% against ARR and improves mean admission delay. It also incurs substantially more switches than ARR, and cannot claim shorter total runtime under the current zero-overhead model. Individual workloads can favor another policy. The current application uses the exact Phase 5.3 engine; earlier user-screenshot differences in V2/V3 switch counts remain unresolved without an identical exported input and engine comparison.

## Live monitoring
/proc/stat aggregate CPU counter differences exclude idle and iowait from busy time; initial sample is unknown. /proc/meminfo provides MemAvailable and swap information. /proc/loadavg via os.getloadavg returns average runnable/uninterruptible demand, not CPU percentage. /proc/pressure/{cpu,memory,io} provides optional avg10 some stall time. /proc/PID/status provides visible process name/state/RSS; shared pages may be counted across processes. Data are local to the machine or namespace where server.py runs. No process killing, priority changes or kernel modifications.

## Viva questions
1. Why dynamic quantum? A fixed quantum can increase switches or slow response; recomputing at dispatch incorporates remaining simulated workload. Bounds protect responsiveness but are heuristic.
2. Why is this resource-aware? Memory admission is finite, and V2/V3 use allocation and deferred jobs in decisions. V3 predicts admissions after completion.
3. Why does the quantum remain constant while a job runs? It is assigned at dispatch; countdown and remaining burst change each tick. V2/V3 may preempt under a defined condition.
4. Why do all policies often finish at the same time? One CPU, same total burst, no context-switch cost; if continuously busy, elapsed time is the same.
5. Why is V3 not always best? Interactive preference and memory release can increase waiting for other jobs and switch costs; workload composition matters.
6. Is this a real Linux scheduler? No. It is a discrete-time simulator plus a read-only live monitor. An implementation using real task burst estimates, multiprocessor scheduling, I/O and measured overhead is future work.

## Demonstration and limits
Use memory release demo (t=7 and t=8), early preemption demo (t=2), quantum demo, and final comparison exports. Show Linux monitor separately. Report trade-offs rather than claiming novelty or universally optimal scheduling. Prior development benchmark seeds were reused during tuning; the final new seed is an additional validation only. Do not call the monitor a feedback controller. Testing includes compile, Python/JS syntax, local HTTP tests and browser interaction with a test bridge; direct browser navigation was blocked by environment policy. Actual local installation and Debian PSI availability must be checked by the user.
