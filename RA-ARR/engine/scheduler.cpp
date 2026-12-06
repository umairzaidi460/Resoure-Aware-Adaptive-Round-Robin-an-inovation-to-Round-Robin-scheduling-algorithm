#include <iostream>
#include <vector>
#include <deque>
#include <algorithm>
#include <iomanip>
#include <string>
#include <set>
using namespace std;

struct Process {
    string id;
    int at, bt, mem, interactive;
    int rem, readySince = 0, first = -1, ct = 0;
};

int main() {
    int n, capacity;
    cout << "Number of processes and RAM capacity (MB): ";
    if (!(cin >> n >> capacity) || n < 1 || n > 100 || capacity < 1 || capacity > 1000000)
        return 1;

    vector<Process> p(n);
    set<string> ids;
    cout << "Enter ID AT BT RAM(MB) Interactive(1/0) for each process:\n";
    for (auto &x : p) {
        if (!(cin >> x.id >> x.at >> x.bt >> x.mem >> x.interactive) ||
            x.at < 0 || x.at > 10000 || x.bt < 1 || x.bt > 10000 ||
            x.mem < 1 || x.mem > capacity ||
            (x.interactive != 0 && x.interactive != 1) || !ids.insert(x.id).second) {
            cerr << "Invalid process data. IDs must be unique and each process must fit in RAM.\n";
            return 1;
        }
        x.rem = x.bt;
    }
    stable_sort(p.begin(), p.end(), [](const Process &a, const Process &b) {
        return a.at < b.at;
    });

    deque<int> ready, deferred;
    int t = 0, used = 0, next = 0, done = 0;
    const int AGE = 8, QMAX = 5;

    // Admit arrived processes in FIFO order whenever enough RAM exists.
    auto admit = [&]() {
        while (next < n && p[next].at <= t) {
            deferred.push_back(next);
            cout << t << " ARRIVE " << p[next].id << '\n';
            next++;
        }
        while (!deferred.empty()) {
            int i = deferred.front();
            if (used + p[i].mem > capacity) break;
            deferred.pop_front();
            used += p[i].mem;
            p[i].readySince = t;
            ready.push_back(i);
            cout << t << " ADMIT " << p[i].id << " RAM=" << used << '/' << capacity << '\n';
        }
    };

    cout << "\n--- Simulation events ---\n";
    while (done < n) {
        admit();
        if (ready.empty()) {
            // No resident runnable process: jump to the next arrival.
            if (next < n) {
                cout << t << '-' << p[next].at << " IDLE\n";
                t = p[next].at;
                continue;
            }
            cerr << "Unexpected empty ready queue.\n";
            return 1;
        }

        bool congested = !deferred.empty() || used * 100 >= capacity * 80 || ready.size() >= 3;
        int sum = 0;
        for (int i : ready) sum += p[i].rem;
        int q = clamp(sum / (int)ready.size(), 1, QMAX);

        // Oldest ready process wins if aging threshold is reached.
        int pos = 0;
        for (int k = 1; k < (int)ready.size(); k++)
            if (p[ready[k]].readySince < p[ready[pos]].readySince) pos = k;

        if (t - p[ready[pos]].readySince < AGE) {
            pos = 0;
            if (congested) {
                for (int k = 0; k < (int)ready.size(); k++)
                    if (p[ready[k]].interactive) { pos = k; break; }
            }
        }

        int i = ready[pos];
        ready.erase(ready.begin() + pos);
        if (congested && p[i].interactive) q = min(q, 2);
        if (p[i].first == -1) p[i].first = t;
        int run = min(q, p[i].rem);
        cout << t << " DISPATCH " << p[i].id << " q=" << q
             << " mode=" << (congested ? "CONGESTED" : "NORMAL") << '\n';

        for (int k = 0; k < run; k++) {
            t++;
            p[i].rem--;
            if (k + 1 < run) admit();
        }
        if (p[i].rem == 0) {
            p[i].ct = t;
            done++;
            used -= p[i].mem;
            cout << t << " COMPLETE " << p[i].id << " RAM=" << used << '/' << capacity << '\n';
            admit();
        } else {
            admit(); // arrivals at the boundary precede the preempted process
            p[i].readySince = t;
            ready.push_back(i);
            cout << t << " REQUEUE " << p[i].id << " rem=" << p[i].rem << '\n';
        }
    }

    double totalW = 0, totalT = 0, totalR = 0;
    cout << "\nID\tAT\tBT\tCT\tTAT\tWT*\tRT\n";
    for (const auto &x : p) {
        int tat = x.ct - x.at, wt = tat - x.bt, rt = x.first - x.at;
        totalW += wt; totalT += tat; totalR += rt;
        cout << x.id << '\t' << x.at << '\t' << x.bt << '\t' << x.ct
             << '\t' << tat << '\t' << wt << '\t' << rt << '\n';
    }
    cout << fixed << setprecision(2)
         << "Average waiting: " << totalW / n << '\n'
         << "Average turnaround: " << totalT / n << '\n'
         << "Average response: " << totalR / n << '\n'
         << "*Waiting includes deferred time before RAM admission.\n";
}
