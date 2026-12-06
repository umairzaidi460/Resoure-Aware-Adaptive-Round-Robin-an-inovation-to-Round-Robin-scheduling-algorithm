#include <iostream>
#include <vector>
#include <deque>
#include <algorithm>
#include <iomanip>
#include <string>
#include <set>
#include <sstream>
using namespace std;

struct Process {
    string id;
    int at, bt, mem, interactive;
    int rem = 0, readySince = 0, admitted = -1, first = -1, ct = 0;
};

struct Slice {
    int start, end, pid; // pid = -1 means CPU idle
};

struct Result {
    string name;
    vector<Process> processes;
    vector<Slice> timeline;
    double waiting = 0, turnaround = 0, response = 0;
    double interactiveResponse = 0, admissionDelay = 0;
    int interactiveCount = 0, peakRAM = 0, switches = 0, dispatches = 0;
    int elapsed = 0, busy = 0;
};

enum Policy { RR, ARR, RA_ARR };

Result simulate(vector<Process> p, int capacity, Policy policy, int fixedQ) {
    Result r;
    r.name = policy == RR ? "RR" : policy == ARR ? "ARR" : "RA-ARR";
    stable_sort(p.begin(), p.end(), [](const Process &a, const Process &b) {
        return a.at < b.at;
    });
    for (auto &x : p) x.rem = x.bt;
    int n = p.size(), t = 0, used = 0, next = 0, done = 0;
    int last = -1;
    const int AGE = 8, QMAX = 5;
    deque<int> ready, deferred;

    // Identical FIFO memory admission for all three policies.
    auto admit = [&]() {
        while (next < n && p[next].at <= t) deferred.push_back(next++);
        while (!deferred.empty()) {
            int i = deferred.front();
            if (used + p[i].mem > capacity) break;
            deferred.pop_front();
            used += p[i].mem;
            r.peakRAM = max(r.peakRAM, used);
            p[i].admitted = p[i].readySince = t;
            ready.push_back(i);
        }
    };

    while (done < n) {
        admit();
        if (ready.empty()) {
            // Valid inputs guarantee a process can fit in empty RAM.
            r.timeline.push_back({t, p[next].at, -1});
            t = p[next].at;
            last = -1;
            continue;
        }

        bool congested = !deferred.empty() || used * 100 >= capacity * 80 || ready.size() >= 3;
        int q = fixedQ, pos = 0;
        if (policy != RR) {
            int sum = 0;
            for (int i : ready) sum += p[i].rem;
            q = clamp(sum / (int)ready.size(), 1, QMAX);
        }

        // Same resource-aware selection rules as Phase 1.
        if (policy == RA_ARR) {
            for (int k = 1; k < (int)ready.size(); k++)
                if (p[ready[k]].readySince < p[ready[pos]].readySince) pos = k;
            if (t - p[ready[pos]].readySince < AGE) {
                pos = 0;
                if (congested) {
                    for (int k = 0; k < (int)ready.size(); k++)
                        if (p[ready[k]].interactive) { pos = k; break; }
                }
            }
        }

        int i = ready[pos];
        ready.erase(ready.begin() + pos);
        if (policy == RA_ARR && congested && p[i].interactive) q = min(q, 2);
        if (p[i].first == -1) p[i].first = t;
        int run = min(q, p[i].rem);
        r.timeline.push_back({t, t + run, i});
        r.dispatches++;
        if (last != -1 && last != i) r.switches++;
        last = i;
        r.busy += run;

        for (int k = 0; k < run; k++) {
            t++;
            p[i].rem--;
            if (k + 1 < run) admit();
        }
        if (p[i].rem == 0) {
            p[i].ct = t;
            done++;
            used -= p[i].mem;
            admit();
        } else {
            admit(); // New arrivals at a slice boundary enter before requeue.
            p[i].readySince = t;
            ready.push_back(i);
        }
    }

    for (const auto &x : p) {
        r.turnaround += x.ct - x.at;
        r.waiting += x.ct - x.at - x.bt;
        r.response += x.first - x.at;
        r.admissionDelay += x.admitted - x.at;
        if (x.interactive) {
            r.interactiveCount++;
            r.interactiveResponse += x.first - x.at;
        }
    }
    r.waiting /= n; r.turnaround /= n; r.response /= n; r.admissionDelay /= n;
    if (r.interactiveCount) r.interactiveResponse /= r.interactiveCount;
    r.elapsed = t;
    r.processes = p;
    return r;
}

void printDetails(const Result &r) {
    cout << "\n--- " << r.name << " timeline ---\n";
    // Keep terminal output manageable for very large workloads.
    size_t limit = min(r.timeline.size(), size_t(100));
    for (size_t j = 0; j < limit; j++) {
        const auto &s = r.timeline[j];
        cout << '[' << s.start << '-' << s.end << ':'
             << (s.pid == -1 ? "IDLE" : r.processes[s.pid].id) << "] ";
        if ((j + 1) % 6 == 0) cout << '\n';
    }
    if (limit < r.timeline.size()) cout << "... (" << r.timeline.size() - limit << " more slices)";
    cout << "\nID\tAT\tBT\tCT\tTAT\tWT\tRT\tAdmission delay\n";
    for (const auto &x : r.processes) {
        cout << x.id << '\t' << x.at << '\t' << x.bt << '\t' << x.ct << '\t'
             << x.ct - x.at << '\t' << x.ct - x.at - x.bt << '\t'
             << x.first - x.at << '\t' << x.admitted - x.at << '\n';
    }
}

int main(int argc, char **argv) {
    int fixedQ = 2;
    if (argc > 2) { cerr << "Usage: ./compare [fixed_RR_quantum]\n"; return 1; }
    if (argc == 2) {
        try {
            size_t consumed;
            fixedQ = stoi(argv[1], &consumed);
            if (consumed != string(argv[1]).size() || fixedQ < 1 || fixedQ > 10000)
                throw 1;
        } catch (...) { cerr << "Quantum must be an integer from 1 to 10000.\n"; return 1; }
    }
    int n, capacity;
    cout << "Number of processes and RAM capacity (MB): ";
    if (!(cin >> n >> capacity) || n < 1 || n > 100 || capacity < 1 || capacity > 1000000) {
        cerr << "Invalid process count or RAM capacity.\n"; return 1;
    }
    vector<Process> p(n);
    set<string> ids;
    cout << "Enter ID AT BT RAM(MB) Interactive(1/0) for each process:\n";
    for (auto &x : p) {
        if (!(cin >> x.id >> x.at >> x.bt >> x.mem >> x.interactive) ||
            x.at < 0 || x.at > 10000 || x.bt < 1 || x.bt > 10000 ||
            x.mem < 1 || x.mem > capacity || (x.interactive != 0 && x.interactive != 1) ||
            !ids.insert(x.id).second) {
            cerr << "Invalid process data. IDs must be unique and each process must fit in RAM.\n";
            return 1;
        }
    }
    vector<Result> results;
    for (Policy policy : {RR, ARR, RA_ARR}) {
        results.push_back(simulate(p, capacity, policy, fixedQ));
        printDetails(results.back());
    }
    cout << "\n=== COMPARISON (fixed RR quantum = " << fixedQ << ") ===\n";
    cout << left << setw(30) << "Metric";
    for (const auto &r : results) cout << right << setw(14) << r.name;
    cout << '\n' << fixed << setprecision(2);
    auto row = [&](const string &label, auto value) {
        cout << left << setw(30) << label;
        for (const auto &r : results) cout << right << setw(14) << value(r);
        cout << '\n';
    };
    row("Avg waiting", [](const Result &r) { return r.waiting; });
    row("Avg turnaround", [](const Result &r) { return r.turnaround; });
    row("Avg response", [](const Result &r) { return r.response; });
    row("Interactive avg response", [](const Result &r) {
        if (!r.interactiveCount) return string("N/A");
        // Use 2 decimal places, matching the other timing metrics.
        ostringstream out;
        out << fixed << setprecision(2) << r.interactiveResponse;
        return out.str();
    });
    row("Avg admission delay", [](const Result &r) { return r.admissionDelay; });
    row("Process-to-process switches", [](const Result &r) { return r.switches; });
    row("CPU dispatches", [](const Result &r) { return r.dispatches; });
    row("Peak allocated RAM (MB)", [](const Result &r) { return r.peakRAM; });
    row("Peak RAM utilization (%)", [&](const Result &r) { return 100.0 * r.peakRAM / capacity; });
    row("CPU utilization (%)", [](const Result &r) { return 100.0 * r.busy / r.elapsed; });
    row("Total elapsed time", [](const Result &r) { return r.elapsed; });
    cout << "\nWaiting includes RAM admission delay. Switches exclude idle transitions.\n"
         << "CPU utilization assumes zero dispatch overhead. All times are simulated units.\n";
}
