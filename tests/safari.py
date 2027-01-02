"""Clicks through the office in the real Safari, as a person would. Only on a Mac.
Safari is not like the others in one way: a button that is clicked does not get the focus.
usage: python3 tests/safari.py PROGRAM"""
import json, os, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request

PORT, DRIVER = 4788, "http://127.0.0.1:4789"
program = os.path.abspath(sys.argv[1])
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
direct = urllib.request.build_opener(urllib.request.ProxyHandler({}))
bad = 0


def ask(method, path, body=None):
    data = None if body is None else json.dumps(body).encode()
    try:
        with direct.open(urllib.request.Request(DRIVER + path, data, {"Content-Type": "application/json"}, method=method), timeout=60) as reply:
            return json.load(reply)["value"]
    except urllib.error.HTTPError as e:
        raise RuntimeError(json.load(e)["value"]["message"][:300]) from None


recording = False


def until(what, look, seconds=15):
    """Waits for something to be true, and says if it never was."""
    global bad
    end = time.time() + seconds
    while time.time() < end:
        got = look()
        if got:
            print("ok   ", what)
            return got
        time.sleep(0.2)
    bad += 1
    print("FAULT", what)
    if recording:
        try:
            print("  a window is open:", bool(run("return !!document.querySelector('dialog[open]')")), "| fields:", run("return [...document.querySelectorAll('dialog input, .rename input')].slice(0, 3).map((f) => f.value)"), "| it says:", run("return document.querySelector('dialog .wrong')?.textContent"))
            print("  the office has:", run("const x = new XMLHttpRequest(); x.open('GET', '/api/state', false); x.send(); const s = JSON.parse(x.responseText); return [s.seq, s.settings.office, s.team.map((p) => p.name).join(' ')]"))
            print("  seen:", " / ".join(run("return window.seen.slice(-45)")))
        except Exception as e:
            print("  ", e)
    return None


place = tempfile.mkdtemp()
for name in ("web", "team", "bench", "skills", "companies", "shared"):
    shutil.copytree(name, os.path.join(place, name))
os.mkdir(os.path.join(place, ".office"))
with open(os.path.join(place, ".office/settings.json"), "w") as f:
    f.write('{"brain":"practice","welcomed":true}')
with open(os.path.join(place, "shared", "Sunday plan.md"), "w") as f:
    f.write("# Open on Sundays\n\nFrom March on.\n\n## What it costs\n\n| Item | Sum |\n|---|---|\n| Wages | 420.00 |\n| Power | 69.50 |\n| Total | 489.50 |\n\n## We need one more person\n\n- On Sundays from 9 to 5\n\nNotes: ask Mary first.\n")
office = subprocess.Popen([program, "--dir", place, "--no-open", "--port", str(PORT)], stderr=subprocess.DEVNULL)
driver = subprocess.Popen(["safaridriver", "-p", DRIVER.rsplit(":", 1)[1]])
session = None
try:
    for turn in range(10):
        time.sleep(1.5)
        try:
            session = "/session/" + ask("POST", "/session", {"capabilities": {"alwaysMatch": {"browserName": "safari"}}})["sessionId"]
            break
        except (OSError, RuntimeError) as e:
            print("Safari is not ready:", e)
    if not session:
        sys.exit("Safari did not start.")

    def run(script, *args):
        return ask("POST", session + "/execute/sync", {"script": script, "args": list(args)})

    def find(css, text=""):
        """The first thing that can be seen, with these words in it."""
        return run("return [...document.querySelectorAll(arguments[0])].find((e) => e.getClientRects().length && e.textContent.includes(arguments[1])) ?? null", css, text)

    def click(css, text=""):
        e = until(f"there is: {text or css}", lambda: find(css, text))
        if e:
            ask("POST", f"{session}/element/{next(iter(e.values()))}/click", {})

    def write(css, words):
        e = until(f"there is: {css}", lambda: find(css))
        if e:
            e = next(iter(e.values()))
            ask("POST", f"{session}/element/{e}/clear", {})
            ask("POST", f"{session}/element/{e}/value", {"text": words})

    def drag(css, text, to):
        """Takes something with the mouse and lets go of it over something else."""
        a, b = until(f"there is: {text}", lambda: find(css, text)), find(to)
        if a and b:
            move = lambda e, x, y, ms: {"type": "pointerMove", "duration": ms, "origin": e, "x": x, "y": y}
            ask("POST", session + "/actions", {"actions": [{"type": "pointer", "id": "mouse", "parameters": {"pointerType": "mouse"}, "actions": [
                move(a, 0, 0, 0), {"type": "pointerDown", "button": 0}, move(a, 12, 12, 150), move(b, 0, 30, 300), move(b, 0, 40, 150), {"type": "pointerUp", "button": 0}]}]})
            ask("DELETE", session + "/actions")

    window = lambda words: until(f"a window says: {words}", lambda: find("dialog[open]", words))

    def shut():
        run("document.querySelector('dialog').close()")

    ask("POST", session + "/window/rect", {"width": 1280, "height": 860})
    ask("POST", session + "/url", {"url": f"http://127.0.0.1:{PORT}"})
    until("the team is there", lambda: run("return document.querySelectorAll('#cards li').length") > 5)
    print(run("return navigator.userAgent"), "| without 3D" if run("return document.body.classList.contains('flat')") else "| with 3D")
    run("localStorage.setItem('steps', '{\"hidden\":true}')")

    click('#cards [data-id="bex"] button')

    # Once in a while a new name does not arrive. So the page writes down what it gets to see.
    run("""window.seen = []; const note = (x) => window.seen.push(Math.round(performance.now()) + ' ' + x), ask = window.fetch;
        for (const what of ['click', 'submit', 'keydown', 'focusin', 'blur']) window.addEventListener(what, (e) => note(what + ' ' + (e.key ?? (e.target.getAttribute?.('aria-label') || e.target.textContent || e.target.nodeName || 'window')).slice(0, 24)), true);
        window.fetch = (...a) => { const answer = ask(...a); answer.then((r) => note(a[0] + ' ' + r.status), (e) => note(a[0] + ' ' + e)); return answer; };
        const ear = new EventSource('/api/feed'); ear.onopen = () => note('ear open'); ear.onerror = () => note('ear closed'); ear.onmessage = (m) => { const e = JSON.parse(m.data); if (e.kind !== 'text') note('news ' + e.seq + ' ' + e.kind); };
        window.addEventListener('unhandledrejection', (e) => note('wrong: ' + e.reason));
        // What holds the page up: every drawing call that takes long, and every time that nothing moved.
        window.held = []; const hold = (x) => { note(x); window.held.push(Math.round(performance.now()) + ' ' + x); };
        for (const [what, kind] of [['2d', CanvasRenderingContext2D], ['gl', WebGL2RenderingContext], ['canvas', HTMLCanvasElement]]) for (const name of Object.getOwnPropertyNames(kind.prototype)) {
          const was = Object.getOwnPropertyDescriptor(kind.prototype, name);
          if (typeof was.value !== 'function' || name === 'constructor') continue;
          kind.prototype[name] = function (...a) { const from = performance.now(), got = was.value.apply(this, a), took = performance.now() - from; if (took > 400) hold('SLOW ' + what + '.' + name + ' ' + Math.round(took) + ' ms, ' + (this.canvas ?? this).width + ' wide' + (a[0]?.width ? ' from ' + a[0].width + ' wide' : '')); return got; };
        }
        let beat = performance.now(), turn = beat, turns = 0;
        setInterval(() => { const now = performance.now(); if (now - beat > 1000) hold('STILL ' + Math.round(now - beat) + ' ms'); beat = now; }, 100);
        const tick = () => { const now = performance.now(); if (now - turn > 1500) hold('NO PICTURE ' + Math.round(now - turn) + ' ms'); turn = now; turns++; window.turns = turns; requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        const of = document.createElement('canvas').getContext('webgl2'), more = of?.getExtension('WEBGL_debug_renderer_info');
        window.chip = of ? of.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : of.RENDERER) : 'none';""")
    print("graphics:", run("return window.chip"))
    recording = True

    # What went wrong once, put back for one click: a menu that closes as soon as the focus is gone.
    # It only says what this browser does, so that we know the clicks below are worth something.
    click("#chat .menu summary")
    run("const m = document.querySelector('#chat .menu'); window.once = (e) => { if (!m.contains(e.relatedTarget)) m.open = false; }; m.addEventListener('focusout', once)")
    click("#chat .menu button", "Change name, job or look")
    time.sleep(1)
    print("with the old rule, the click", "arrives" if find("dialog[open]") else "gets lost")
    run("document.querySelector('dialog').close(); document.querySelector('#chat .menu').removeEventListener('focusout', once); document.querySelector('#chat .menu').open = false")

    # The menu beside a name. Each line has to do something.
    for line, words in (("screen", "Bex"), ("notebook", "notebook"), ("What Bex made", ""), ("Fire Bex", "Fire Bex"), ("Change name, job or look", "Change Bex")):
        click("#chat .menu summary")
        click("#chat .menu button", line)
        window(words)
        if not line.startswith("Change"):
            shut()
    names = ["Bex", "Nora", "Lena", "Mina", "Gina", "Rosa", "Vera", "Ida", "Uma", "Kira", "Nina"]
    for before, name in zip(names, names[1:]):
        if before != "Bex":
            click("#chat .menu summary")
            click("#chat .menu button", "Change name, job or look")
            window(f"Change {before}")
        write('dialog input[maxlength="40"]', name)
        click("dialog button", "Save changes")
        if not until(f"{before} is {name}", lambda: find("#chat h2", name) and not find("dialog[open]")):
            break
    click("#chat .pen")
    write(".rename input", "Tina")
    click(".rename button", "Save")
    until("Nina is Tina", lambda: find("#chat h2", "Tina"))
    click('#chat header button[aria-label^="Close"]')

    # A correction, and the lesson that comes out of it. In practice mode they say your words back.
    click('#cards [data-id="dot"] button')
    for words in ("What does the cake cost?", "Prices include tax."):
        write("#chat .write textarea", words)
        click("#chat .send")
        until("Dot has answered", lambda: run("return [...document.querySelectorAll('#chat .take')].some((e) => e.textContent === 'Not right?') && !document.querySelector('#chat .send.stop')"), 20)
        if words.endswith("?"):
            click("#chat .take", "Not right?")
    click(".lesson.open button", "Keep for everyone")
    until("everyone goes by it", lambda: find("#chat .lesson", "Everyone goes by this now"))
    click('#chat header button[aria-label^="Close"]')

    # A card on the kanban board: dragged to start it, and ticked off with its button.
    click('#bar [data-do="kanban"]')
    write(".kbadd textarea", "Sweep the floor")
    run("document.querySelector('.kbadd select').value = 'otto'")
    click(".kbadd button", "Add")
    drag(".kbcard .kbhead", "Otto", '.kbcol[data-id="doing"]')
    until("Otto has done it", lambda: find('.kbcol[data-id="yours"] .kbcard', "Sweep the floor"), 20)
    time.sleep(1)  # Until the card has slid there.
    click('.kbcol[data-id="yours"] .kbcard button', "Tick off")
    until("it is ticked off", lambda: find('.kbcol[data-id="done"] .kbcard', "Sweep the floor"))

    # A card that is removed comes back. Then the team works through the board by itself.
    write(".kbadd textarea", "Count the chairs")
    run("document.querySelector('.kbadd select').value = 'dot'")
    click(".kbadd button", "Add")
    click('.kbcol[data-id="todo"] .kblook', "Count the chairs")
    run("const d = document.querySelector('.kbcard input[type=date]'); d.value = '2027-01-01'; d.dispatchEvent(new Event('change'))")
    until("it says that the card is late", lambda: find(".kbcard .kbhot", "late"))
    click(".kbcard button", "Remove")
    click("#note button", "Undo")
    until("the card is back", lambda: find('.kbcol[data-id="todo"] .kbcard', "Count the chairs"))
    click(".rungo")
    click(".run button", "Start working")
    until("the team has done it", lambda: find('.run[data-mode="end"]', "The team is done"), 40)
    until("and somebody has checked it", lambda: find(".kbcard .kbfine"))
    shut()

    # A file turned into one for Word, Excel and PowerPoint, which the browser makes by itself.
    run("window.made = []; const was = URL.createObjectURL; URL.createObjectURL = (b) => { window.made.push(b.type + ' ' + b.size); return was.call(URL, b); }")
    click('#bar [data-do="files"]')
    click(".cabinet button", "Sunday plan.md")
    click("dialog button", "Save as")
    for n, end in enumerate(("docx", "xlsx", "pptx")):
        until(f"it can become {end}", lambda: find(f'.saveas [data-as="{end}"]'))
        click(f'.saveas [data-as="{end}"]')
        until(f"it says that the {end} is saved", lambda: find(".saveas [role=status]", f"Sunday plan.{end}"))
    print(run("return window.made.join(', ')"))
    shut()

    # The names in one window. Once in a while a name did not arrive right after a file was saved, so
    # this is done several times, and the page writes down what it gets to see.
    for turn in range(8):
        name = f"Crumb Bakery {turn}" if turn < 7 else "Crumb Bakery"
        click('#bar [data-do="files"]')
        click(".cabinet button", "Sunday plan.md")
        click("dialog button", "Save as")
        click('.saveas [data-as="pptx"]')
        until("it is saved", lambda: find(".saveas [role=status]", "Sunday plan.pptx"))
        shut()
        run("window.seen.length = 0")
        click("#called")
        write('.names input[aria-label="Name of: The office"]', name)
        click("dialog button", "Save the names")
        if not until(f"the office is called {name}", lambda: run("return document.querySelector('#called').textContent") == name):
            run("document.querySelector('dialog')?.close()")
    # The same without typing: what is left is the office, its news and the page.
    print("names without typing:", ask("POST", session + "/execute/async", {"args": [], "script": """const done = arguments[0];
        (async () => { let late = 0, lost = [], post = (office) => fetch('/api/names', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Office': '1' }, body: JSON.stringify({ names: [{ id: 'office', name: office }] }) });
          for (let i = 0; i < 40; i++) { const name = i < 39 ? 'Turn ' + i : 'Crumb Bakery', from = performance.now(); await post(name);
            while (document.querySelector('#called').textContent !== name && performance.now() - from < 2000) await new Promise((r) => setTimeout(r, 5));
            const took = performance.now() - from; if (took >= 2000) lost.push(i); else late = Math.max(late, took); }
          done('the slowest ' + Math.round(late) + ' ms, lost: ' + (lost.join(' ') || 'none')); })().catch((e) => done(String(e)));"""}))
    print("feeds opened again:", ask("POST", session + "/execute/async", {"script": "const done = arguments[0]; import('/app.js').then((m) => done(m.app.reopened), (e) => done(String(e)))", "args": []}))

    # What is along the bottom.
    for what in ("job", "kanban", "files", "hire", "calendar", "book", "board", "settings"):
        if not find(f'#bar [data-do="{what}"]'):
            click("#more")
        click(f'#bar [data-do="{what}"]')
        window("")
        shut()
    until("the page never stood still for 10 seconds", lambda: not run("return window.held.some((x) => / STILL \\d{5}/.test(x))"), 1)
    print(f"{bad} faults" if bad else "Safari can do all of it.")
    print("held up:", " / ".join(run("return window.held")) or "never", "| pictures:", run("return window.turns"), "in", run("return Math.round(performance.now() / 1000)"), "seconds")
finally:
    if session:
        try:
            ask("DELETE", session)
        except (OSError, RuntimeError):
            pass
    driver.terminate()
    office.terminate()
sys.exit(1 if bad else 0)
