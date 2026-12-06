# Research workloads (not shown in the clean interface)

The clean frontend exposes RR, ARR and RA-ARR (the original internal `RA-ARR V3`). The C++ engine and benchmark scripts still return five policies. The historical V1/V2 names are retained in research data. CSV and JSON from the clean interface contain only the three displayed policies; the raw API and benchmark files preserve the original internal identifiers.

All examples below use capacity 1000 MB and fixed RR quantum 2. Columns: ID AT BT RAM(MB) Interactive(1/0). Enter these manually if needed. The default Load example uses the memory release case.

## Original sample — general validation
```
P1 0 8 300 0
P2 0 4 200 1
P3 1 10 400 0
P4 2 3 200 1
P5 3 5 300 0
```
## Heavy workload — mixed long background jobs and short interactive jobs
```
P1 0 20 200 0
P2 0 15 200 0
P3 0 2 200 1
P4 1 3 200 1
P5 2 10 200 0
```
## Quantum demo — changing quantum across dispatches
```
P1 0 9 200 0
P2 0 3 200 1
P3 0 2 200 1
```
## Early preemption — interactive first CPU access
```
Compiler 0 24 300 0
Editor 2 3 150 1
Terminal 5 2 100 1
Worker 6 15 300 0
```
## Memory release — the single visible example
```
P1 0 8 300 1
P2 0 4 200 1
P3 1 10 400 1
P4 2 3 200 1
P5 3 5 300 0
P6 0 5 200 0
```
In the final RA-ARR policy, P2 completes at t=8 and P3 enters memory at t=8. This is a teaching example, not evidence of universal superiority. The host monitor is read-only and independent of the simulator.
