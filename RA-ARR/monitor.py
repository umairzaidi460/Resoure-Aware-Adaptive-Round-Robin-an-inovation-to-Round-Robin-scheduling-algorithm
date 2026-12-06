"""Read-only Linux host telemetry. No scheduler control and no external packages."""
from pathlib import Path
import os
import time

PROC = Path('/proc')
_previous_cpu = None


def cpu_sample():
    global _previous_cpu
    fields = [int(x) for x in (PROC / 'stat').read_text().splitlines()[0].split()[1:9]]
    if len(fields) < 4:
        raise ValueError('Invalid CPU counters')
    total = sum(fields)
    idle = fields[3] + (fields[4] if len(fields) > 4 else 0)
    prev, _previous_cpu = _previous_cpu, (total, idle)
    if prev is None or total <= prev[0] or idle < prev[1]:
        return None
    return round(max(0, min(100, 100 * (1 - (idle-prev[1])/(total-prev[0])))), 1)


def memory_sample():
    data = {}
    for line in (PROC / 'meminfo').read_text().splitlines():
        key, _, value = line.partition(':')
        data[key] = int(value.split()[0])
    total, available = data['MemTotal'], data.get('MemAvailable')
    return {'totalMiB': round(total/1024, 1),
            'availableMiB': round(available/1024, 1) if available is not None else None,
            'usedPercent': round(100*(total-available)/total, 1) if available is not None and total else None,
            'swapTotalMiB': round(data.get('SwapTotal', 0)/1024, 1),
            'swapUsedMiB': round((data.get('SwapTotal', 0)-data.get('SwapFree', 0))/1024, 1)}


def pressure(kind):
    try:
        for line in (PROC / 'pressure' / kind).read_text().splitlines():
            fields = line.split()
            if fields[0] == 'some':
                return float(dict(x.split('=',1) for x in fields[1:])['avg10'])
    except (OSError, ValueError, KeyError, IndexError):
        pass
    return None


def processes():
    # Only PID, kernel process name, state and RSS. No command lines, env, or user names.
    seen = 0
    readable = []
    for path in PROC.iterdir():
        if not path.name.isdigit():
            continue
        seen += 1
        try:
            fields = {}
            for line in (path / 'status').read_text(errors='replace').splitlines():
                key, _, value = line.partition(':')
                if key in ('Name', 'State', 'VmRSS'):
                    fields[key] = value.strip()
            if 'VmRSS' not in fields:
                continue
            readable.append({'pid': int(path.name), 'name': fields.get('Name','?'),
                             'state': fields.get('State','?').split()[0],
                             'rssMiB': round(int(fields['VmRSS'].split()[0])/1024, 1)})
        except (OSError, ValueError, IndexError):
            continue  # process may have exited or be inaccessible
    readable.sort(key=lambda p: (-p['rssMiB'], p['pid']))
    return seen, readable[:8]


def snapshot():
    cpu = cpu_sample()
    mem = memory_sample()
    load = os.getloadavg()
    count, top = processes()
    return {'timestamp': time.time(), 'cpuPercent': cpu, 'logicalCPUs': os.cpu_count(),
            'memory': mem, 'loadAverage': list(load), 'visibleProcesses': count,
            'pressure': {k: pressure(k) for k in ('cpu', 'memory', 'io')}, 'topRSS': top}
