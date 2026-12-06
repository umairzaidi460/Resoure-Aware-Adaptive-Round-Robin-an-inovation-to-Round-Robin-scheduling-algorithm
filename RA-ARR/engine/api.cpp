// Phase 5.3: preserve RR, ARR, V1 and V2; add memory-release-aware V3.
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
    int quantum = 0, baseQuantum = 0, sum = 0, count = 0, remaining = 0;
    int ram = 0, deferred = 0, wait = 0;
    bool congested = false;
    int quantumLimit = 5;
    bool earlyPreempt = false;
    int queuePenalty = 0, ramPenalty = 0, deferredPenalty = 0;
    int releaseMB = 0, unlockCount = 0;
    vector<string> unlockIds;
    string reason;
    vector<pair<int,int>> readyBursts; // process index, RBT at dispatch
    Slice(int a, int b, int i): start(a), end(b), pid(i) {}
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

enum Policy { RR, ARR, RA_ARR, RA_ARR_V2, RA_ARR_V3 };

Result simulate(vector<Process> p, int capacity, Policy policy, int fixedQ) {
    Result r;
    r.name = policy == RR ? "RR" : policy == ARR ? "ARR" : policy == RA_ARR ? "RA-ARR" : policy == RA_ARR_V2 ? "RA-ARR V2" : "RA-ARR V3";
    stable_sort(p.begin(), p.end(), [](const Process &a, const Process &b) {
        return a.at < b.at;
    });
    for (auto &x : p) x.rem = x.bt;
    int n = p.size(), t = 0, used = 0, next = 0, done = 0;
    int last = -1;
    const int AGE = 8, QMAX = 5;
    deque<int> ready, deferred;

    // Identical FIFO memory admission for all five policies.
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
        int sum = 0;
        vector<pair<int,int>> readyBursts;
        for (int j : ready) { sum += p[j].rem; readyBursts.push_back({j,p[j].rem}); }
        int q = policy == RR ? fixedQ : clamp(sum / (int)ready.size(), 1, QMAX);
        // V2: deterministic workload feedback, not actual hardware PSI.
        int queuePenalty = min(6, 2*((int)ready.size()-1));
        int ramPenalty = 4*used/capacity;
        int deferredPenalty = min(3,(int)deferred.size());
        int limit = policy == RR ? fixedQ : QMAX;
        if (policy == RA_ARR_V2 || policy == RA_ARR_V3) {
            limit = max(2,12-queuePenalty-ramPenalty-deferredPenalty);
            q = clamp(sum/(int)ready.size(),1,limit);
        }
        int baseQuantum = q, pos = 0;
        string reason = "FIFO";

        // Same resource-aware selection rules as Phase 1.
        if (policy == RA_ARR) {
            for (int k = 1; k < (int)ready.size(); k++)
                if (p[ready[k]].readySince < p[ready[pos]].readySince) pos = k;
            if (t - p[ready[pos]].readySince >= AGE) reason = "AGING";
            if (t - p[ready[pos]].readySince < AGE) {
                pos = 0;
                if (congested) {
                    for (int k = 0; k < (int)ready.size(); k++)
                        if (p[ready[k]].interactive) { pos = k; reason = "INTERACTIVE"; break; }
                }
            }
        }

        // V2: protect long-waiting ready jobs, then first response of interactive
        // jobs, then other interactive jobs. FIFO breaks equal priority ties.
        if (policy == RA_ARR_V2 || policy == RA_ARR_V3) {
            for (int k=1;k<(int)ready.size();k++)
                if (p[ready[k]].readySince < p[ready[pos]].readySince) pos=k;
            if (t-p[ready[pos]].readySince >= 12) reason="AGING";
            else {
                pos=0;
                auto score = [&](int j) { return p[j].interactive ? (p[j].first<0 ? 2 : 1) : 0; };
                for (int k=1;k<(int)ready.size();k++)
                    if (score(ready[k])>score(ready[pos])) pos=k;
                if (p[ready[pos]].interactive) reason=p[ready[pos]].first<0 ? "FIRST_RESPONSE" : "INTERACTIVE";
            }
        }
        // V3: a bounded completion opportunity under memory contention.
        // Aging and interactive first response keep their V2 priority.
        // Predict the FIFO prefix that can fit if a ready job finishes now.
        // Score = predicted admissions / remaining CPU time, exact integer comparison.
        vector<string> unlockIds;
        int releaseMB=0;
        if (policy==RA_ARR_V3 && !deferred.empty() && reason!="AGING" && reason!="FIRST_RESPONSE") {
            int best=-1, bestCount=0, bestTime=1;
            vector<string> bestIds;
            for (int k=0;k<(int)ready.size();k++) {
                int j=ready[k], rem=p[j].rem;
                if (rem>min(limit,4)) continue; // bound completion commitment
                int free=capacity-used+p[j].mem;
                vector<string> ids;
                for (int a:deferred) {
                    if (p[a].mem>free) break;
                    free-=p[a].mem; ids.push_back(p[a].id);
                }
                int count=ids.size();
                if (!count) continue;
                if (best<0 || count*bestTime>bestCount*rem ||
                    (count*bestTime==bestCount*rem && rem<bestTime)) {
                    best=k; bestCount=count; bestTime=rem; bestIds=move(ids);
                }
            }
            if (best>=0) {
                pos=best; reason="MEMORY_RELEASE";
                unlockIds=move(bestIds); releaseMB=p[ready[pos]].mem;
            }
        }
        int i = ready[pos];
        ready.erase(ready.begin() + pos);
        if (policy == RA_ARR && congested && p[i].interactive) q = min(q, 2);
        if ((policy == RA_ARR_V2 || policy == RA_ARR_V3) && p[i].interactive && ready.size()>0 && reason!="AGING") q=min(q,4);
        if (reason=="MEMORY_RELEASE") q=p[i].rem;
        if (p[i].first == -1) p[i].first = t;
        int run = min(q, p[i].rem);
        Slice slice{t, t + run, i};
        slice.quantum = q; slice.baseQuantum = baseQuantum; slice.sum = sum;
        slice.count = readyBursts.size(); slice.remaining = p[i].rem;
        slice.ram = used; slice.deferred = deferred.size(); slice.congested = congested;
        slice.wait = t - p[i].readySince; slice.reason = reason;
        slice.quantumLimit=limit;
        slice.releaseMB=releaseMB; slice.unlockCount=unlockIds.size(); slice.unlockIds=move(unlockIds);
        slice.queuePenalty=queuePenalty; slice.ramPenalty=ramPenalty; slice.deferredPenalty=deferredPenalty;
        slice.readyBursts = move(readyBursts);
        r.timeline.push_back(move(slice));
        r.dispatches++;
        if (last != -1 && last != i) r.switches++;
        last = i;
        for (int k = 0; k < run; k++) {
            t++;
            p[i].rem--;
            r.busy++;
            if (k + 1 < run) {
                admit();
                // Preempt only a background, non-aged slice, after at least one
                // unit, for a newly admitted interactive job needing first CPU.
                if ((policy==RA_ARR_V2 || policy==RA_ARR_V3) && !p[i].interactive && reason!="AGING" &&
                    any_of(ready.begin(),ready.end(),[&](int j){return p[j].interactive && p[j].first<0 && p[j].admitted==t;})) {
                    r.timeline.back().earlyPreempt=true;
                    break;
                }
            }
        }
        r.timeline.back().end=t;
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


// IDs are limited to ASCII letters, digits, underscore and hyphen for JSON safety.
bool validId(const string &id) {
    if (id.empty() || id.size() > 32) return false;
    for (char c : id)
        if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
              (c >= '0' && c <= '9') || c == '_' || c == '-')) return false;
    return true;
}
void printJson(const Result &r, int capacity) {
    cout << "{\"name\":\"" << r.name << "\",\"metrics\":{";
    cout << "\"waiting\":" << r.waiting << ",\"turnaround\":" << r.turnaround
         << ",\"response\":" << r.response << ",\"interactiveResponse\":";
    if (r.interactiveCount) cout << r.interactiveResponse; else cout << "null";
    cout << ",\"admissionDelay\":" << r.admissionDelay
         << ",\"switches\":" << r.switches << ",\"dispatches\":" << r.dispatches
         << ",\"peakRAM\":" << r.peakRAM << ",\"ramUtilization\":" << 100.0*r.peakRAM/capacity
         << ",\"cpuUtilization\":" << 100.0*r.busy/r.elapsed << ",\"elapsed\":" << r.elapsed << "},\"processes\":[";
    for (size_t j=0;j<r.processes.size();j++) {
        const auto &p=r.processes[j]; if(j) cout << ',';
        cout << "{\"id\":\"" << p.id << "\",\"at\":" << p.at << ",\"bt\":" << p.bt
             << ",\"mem\":" << p.mem << ",\"interactive\":" << (p.interactive?"true":"false")
             << ",\"admitted\":" << p.admitted << ",\"first\":" << p.first << ",\"ct\":" << p.ct
             << ",\"tat\":" << p.ct-p.at << ",\"wt\":" << p.ct-p.at-p.bt
             << ",\"rt\":" << p.first-p.at << ",\"admissionDelay\":" << p.admitted-p.at << '}';
    }
    cout << "],\"timeline\":[";
    for(size_t j=0;j<r.timeline.size();j++) {
        const auto &s=r.timeline[j]; if(j) cout << ',';
        cout << "{\"start\":" << s.start << ",\"end\":" << s.end << ",\"id\":";
        if(s.pid==-1) cout << "null"; else cout << '"' << r.processes[s.pid].id << '"';
        if(s.pid!=-1) {
            cout << ",\"quantum\":" << s.quantum << ",\"baseQuantum\":" << s.baseQuantum
                 << ",\"sum\":" << s.sum << ",\"count\":" << s.count
                 << ",\"remaining\":" << s.remaining << ",\"ram\":" << s.ram
                 << ",\"deferred\":" << s.deferred << ",\"wait\":" << s.wait
                 << ",\"congested\":" << (s.congested?"true":"false")
                 << ",\"quantumLimit\":" << s.quantumLimit << ",\"queuePenalty\":" << s.queuePenalty
                 << ",\"ramPenalty\":" << s.ramPenalty << ",\"deferredPenalty\":" << s.deferredPenalty
                 << ",\"earlyPreempt\":" << (s.earlyPreempt?"true":"false")
                 << ",\"reason\":\"" << s.reason << "\",\"readyBursts\":[";
            for(size_t k=0;k<s.readyBursts.size();k++) {
                if(k) cout << ',';
                cout << "{\"id\":\"" << r.processes[s.readyBursts[k].first].id
                     << "\",\"remaining\":" << s.readyBursts[k].second << '}';
            }
            cout << ']';
            if (r.name=="RA-ARR V3") {
                cout << ",\"releaseMB\":" << s.releaseMB << ",\"unlockCount\":" << s.unlockCount << ",\"unlockIds\":[";
                for(size_t k=0;k<s.unlockIds.size();k++) { if(k) cout << ','; cout << '"' << s.unlockIds[k] << '"'; }
                cout << ']';
            }
        }
        cout << '}';
    }
    cout << "]}";
}
int main() {
    int n, capacity, fixedQ;
    if (!(cin >> n >> capacity >> fixedQ) || n<1 || n>100 || capacity<1 || capacity>1000000 || fixedQ<1 || fixedQ>10000) {
        cerr << "Invalid configuration.\n"; return 1;
    }
    vector<Process> p(n); set<string> ids; int total=0;
    for (auto &x : p) {
        if (!(cin >> x.id >> x.at >> x.bt >> x.mem >> x.interactive) || !validId(x.id) || !ids.insert(x.id).second ||
            x.at<0 || x.at>10000 || x.bt<1 || x.bt>10000 || x.mem<1 || x.mem>capacity || (x.interactive!=0 && x.interactive!=1)) {
            cerr << "Invalid process data.\n"; return 1;
        }
        total += x.bt;
    }
    if(total>10000) { cerr << "Total burst time exceeds 10000.\n"; return 1; }
    cout << setprecision(12) << "{\"capacity\":" << capacity << ",\"fixedQuantum\":" << fixedQ << ",\"results\":[";
    bool first=true;
    for (Policy policy : {RR, ARR, RA_ARR, RA_ARR_V2, RA_ARR_V3}) {
        if(!first) cout << ',';
        first=false;
        printJson(simulate(p,capacity,policy,fixedQ),capacity);
    }
    cout << "]}\n";
}
