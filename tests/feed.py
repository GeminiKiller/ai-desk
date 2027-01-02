#!/usr/bin/env python3
"""Changes names as fast as the office can take it, and looks whether the news of every one
arrives at once in every page that listens. Needs nothing but Python.

    python3 tests/feed.py ./ai-desk
"""
import http.client, json, os, shutil, socket, subprocess, sys, tempfile, threading, time

OFFICE, PORT, ROUNDS, PAGES = os.path.abspath(sys.argv[1]), 4798, 300, 3
bad = 0


def call(c, path, body=None):
    head = {"Host": f"127.0.0.1:{PORT}", "Origin": f"http://127.0.0.1:{PORT}", "Content-Type": "application/json", "X-Office": "1"}
    c.request("POST" if body is not None else "GET", path, json.dumps(body) if body is not None else None, head)
    r = c.getresponse()
    return r.status, r.read().decode()


class Page(threading.Thread):
    """Listens to the feed and writes down when it heard what."""
    def __init__(self):
        super().__init__(daemon=True)
        self.heard, self.more = [], threading.Condition()
        self.s = socket.create_connection(("127.0.0.1", PORT))
        self.s.sendall(f"GET /api/feed HTTP/1.1\r\nHost: 127.0.0.1:{PORT}\r\nAccept: text/event-stream\r\n\r\n".encode())

    def run(self):
        rest = b""
        while True:
            got = self.s.recv(65536)
            if not got:
                return
            rest += got
            *lines, rest = rest.split(b"\n")
            news = []
            for line in lines:
                if line.startswith(b"data:"):
                    news.append(json.loads(line[5:]))
            if news:
                with self.more:
                    self.heard += [(time.time(), n) for n in news]
                    self.more.notify_all()

    def hears(self, kind, after, seconds):
        """Seconds until news of this kind with a later number is there, or None."""
        began, end = time.time(), time.time() + seconds
        with self.more:
            while True:
                if any(n["kind"] == kind and n["seq"] > after for _, n in self.heard):
                    return time.time() - began
                if time.time() >= end:
                    return None
                self.more.wait(max(0, end - time.time()))


with tempfile.TemporaryDirectory() as home:
    for name in ("web", "team", "bench", "skills", "companies", "shared"):
        shutil.copytree(name, os.path.join(home, name))
    os.mkdir(os.path.join(home, ".office"))
    with open(os.path.join(home, ".office/settings.json"), "w") as f:
        f.write('{"brain":"practice","welcomed":true}')
    office = subprocess.Popen([OFFICE, "--dir", home, "--port", str(PORT), "--no-open"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            try:
                c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=10)
                call(c, "/api/state")
                break
            except OSError:
                time.sleep(0.1)
        pages = [Page() for _ in range(PAGES)]
        for p in pages:
            p.start()
        time.sleep(0.5)
        slow, lost, worst = 0, 0, 0
        for i in range(ROUNDS):
            # Now and then a pause, because an office that has nothing to do sleeps.
            if i % 10 == 9:
                time.sleep(0.25)
            seq = json.loads(call(c, "/api/state")[1])["seq"]
            status, said = call(c, "/api/names", {"names": [{"id": "office", "name": f"Office {i}"}]})
            if status not in (200, 204):
                print("FAULT the office said", status, said)
                bad += 1
                break
            for n, p in enumerate(pages):
                took = p.hears("team", seq, 3)
                if took is None:
                    lost += 1
                    later = None
                    began = time.time()
                    call(c, "/api/names", {"names": [{"id": "you", "name": f"Boss {i}"}]})
                    if p.hears("team", seq, 3) is not None:
                        later = time.time() - began
                    print(f"  name {i}, page {n}: no news after 3 seconds.", "It came with the next news." if later is not None else "It never came.")
                else:
                    worst = max(worst, took)
                    slow += took > 0.5
        for n, p in enumerate(pages):
            numbers = [x["seq"] for _, x in p.heard]
            if numbers != sorted(numbers):
                bad += 1
                print(f"FAULT page {n} heard the news in the wrong order")
            gaps = [b for a, b in zip(numbers, numbers[1:]) if b != a + 1]
            if gaps:
                bad += 1
                print(f"FAULT page {n} misses what came before number", gaps[:10])
        print(f"{ROUNDS} names, {PAGES} pages: {lost} without news, {slow} slow, the slowest {worst * 1000:.0f} ms")
        bad += lost > 0 or slow > 0
    finally:
        office.terminate()
print("All the news arrives." if not bad else "FAULT some news does not arrive in time")
sys.exit(1 if bad else 0)
