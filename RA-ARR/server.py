"""Local-only RA-ARR demo server. Python standard library; no pip packages."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import json
import re
import subprocess
import monitor

ROOT = Path(__file__).resolve().parent
ENGINE = ROOT / 'engine' / 'scheduler_api'
FILES = {'/': ('index.html', 'text/html; charset=utf-8'),
         '/index.html': ('index.html', 'text/html; charset=utf-8'),
         '/style.css': ('style.css', 'text/css; charset=utf-8'),
         '/app.js': ('app.js', 'text/javascript; charset=utf-8')}


def integer(value, low, high, label):
    if type(value) is not int or not low <= value <= high:
        raise ValueError(f'{label} must be an integer from {low} to {high}.')
    return value


def dataset(data):
    if not isinstance(data, dict):
        raise ValueError('Expected a JSON object.')
    capacity = integer(data.get('capacity'), 1, 1000000, 'RAM capacity')
    quantum = integer(data.get('quantum'), 1, 10000, 'Fixed RR quantum')
    processes = data.get('processes')
    if not isinstance(processes, list) or not 1 <= len(processes) <= 100:
        raise ValueError('Enter between 1 and 100 processes.')
    lines = [f'{len(processes)} {capacity} {quantum}']
    ids = set()
    total = 0
    for i, p in enumerate(processes, 1):
        if not isinstance(p, dict):
            raise ValueError(f'Invalid process at row {i}.')
        pid = p.get('id')
        if not isinstance(pid, str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,32}', pid):
            raise ValueError(f'Row {i}: use 1–32 letters, digits, underscores or hyphens for the ID.')
        if pid in ids:
            raise ValueError(f'Duplicate process ID: {pid}.')
        ids.add(pid)
        at = integer(p.get('at'), 0, 10000, f'{pid} arrival')
        bt = integer(p.get('bt'), 1, 10000, f'{pid} burst')
        mem = integer(p.get('mem'), 1, capacity, f'{pid} RAM')
        interactive = p.get('interactive')
        if type(interactive) is not bool:
            raise ValueError(f'{pid}: interactive must be true or false.')
        total += bt
        lines.append(f'{pid} {at} {bt} {mem} {int(interactive)}')
    if total > 10000:
        raise ValueError('Total burst time must not exceed 10000 in this demo.')
    return '\n'.join(lines) + '\n'


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(10)

    def send(self, status, body, mime):
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(body)

    def reply(self, status, data):
        self.send(status, json.dumps(data, allow_nan=False).encode(), 'application/json; charset=utf-8')

    def do_GET(self):
        if self.path == '/api/monitor':
            if self.headers.get('Host') not in ('127.0.0.1:8000', 'localhost:8000') or self.headers.get('Origin') not in (None, 'http://127.0.0.1:8000', 'http://localhost:8000') or self.headers.get('Sec-Fetch-Site') == 'cross-site':
                self.reply(403, {'error': 'Use the local RA-ARR page.'})
                return
            try:
                self.reply(200, monitor.snapshot())
            except (OSError, ValueError, KeyError, IndexError):
                self.reply(503, {'error': 'Linux /proc telemetry is unavailable.'})
            return
        if self.path not in FILES:
            self.reply(404, {'error': 'Not found.'})
            return
        name, mime = FILES[self.path]
        self.send(200, (ROOT / 'frontend' / name).read_bytes(), mime)

    def do_POST(self):
        if self.path != '/api/simulate':
            self.reply(404, {'error': 'Not found.'})
            return
        if self.headers.get('Host') not in ('127.0.0.1:8000', 'localhost:8000') or self.headers.get('Origin') not in (None, 'http://127.0.0.1:8000', 'http://localhost:8000'):
            self.reply(403, {'error': 'Use the local RA-ARR page.'})
            return
        if self.headers.get_content_type() != 'application/json':
            self.reply(415, {'error': 'Expected application/json.'})
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 1 <= length <= 65536:
                raise ValueError('Invalid request size.')
            text = dataset(json.loads(self.rfile.read(length)))
        except (ValueError, UnicodeError) as e:
            self.reply(400, {'error': str(e)})
            return
        try:
            run = subprocess.run([str(ENGINE)], input=text, text=True, capture_output=True, timeout=5, cwd=ROOT)
            if run.returncode:
                self.reply(500, {'error': run.stderr.strip() or 'C++ engine failed.'})
                return
            self.reply(200, json.loads(run.stdout))
        except (OSError, subprocess.TimeoutExpired, ValueError):
            self.reply(500, {'error': 'Engine unavailable. Compile engine/api.cpp and try again.'})


if __name__ == '__main__':
    if not ENGINE.is_file():
        raise SystemExit('Compile first: g++ -std=c++17 engine/api.cpp -o engine/scheduler_api')
    print('RA-ARR is ready at http://127.0.0.1:8000 (Ctrl+C to stop)', flush=True)
    with HTTPServer(('127.0.0.1', 8000), Handler) as server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print('\nServer stopped.')
