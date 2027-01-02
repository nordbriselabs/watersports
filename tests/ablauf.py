"""Alles rund um die Fahrt: Pause, Ton, Tagesfahrt, Spielen ohne Netz und Installieren. Gestartet von tests/play.py mit --teil pause, tagesfahrt, tagesfahrt2, offline oder installieren."""


def oeffne(b, serve, errors, name, hash="#test", vorher=None, uhr=None, bereit="window.T", w=390, h=664, **k):
    """Eigenes Fenster mit eigenem Speicher, wie ein Handy im Hochformat."""
    k = {"has_touch": True, "is_mobile": True, **k}
    ctx = b.new_context(viewport={"width": w, "height": h}, **k); page = ctx.new_page(); page.set_default_timeout(60_000)
    page.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    page.route("**/*", serve)
    if vorher: page.add_init_script(vorher)
    if uhr: page.clock.set_fixed_time(uhr) # nur das Datum steht, Zeitgeber laufen weiter
    page.goto("http://game.test/" + hash); page.wait_for_function(bereit, timeout=120_000)
    if hash == "#test": page.evaluate("T.R.render = () => {}, document.getElementById('load')?.remove()")
    return page


def pause(b, serve, errors):
    def soll(was, ist, wert=True):
        if ist != wert: errors.append(f"Pause, {was}: {ist} statt {wert}")
    page = oeffne(b, serve, errors, "Pause"); ev = page.evaluate
    offen = lambda: ev("!document.getElementById('blatt').hidden"); ort = lambda: ev("[T.P.x, T.P.z, T.score]")
    ton = lambda s: page.wait_for_function("s => T.snd.x.state === s", arg=s, timeout=5000)
    ev("Object.assign(T.cfg, { sport: 'kite', spot: 'gold', wind: 18, dir: null, start: 'wasser' }), T.setup()"); page.click("#go"); page.wait_for_function("document.getElementById('menu').hidden"); ev("T.play(), T.loop(performance.now())"); ton("running")
    a = ort(); page.wait_for_timeout(500); soll("fährt", ort() != a)
    page.keyboard.down("Space"); page.click("#bm"); page.keyboard.up("Space"); soll("Knopf öffnet das Blatt", offen()); soll("Titel", page.inner_text("#blatt h1"), "Pause"); soll("Knöpfe", ev("[...document.querySelectorAll('#blatt button')].map(b => b.textContent)"), ["Weiter", "Ins Menü"])
    a = ort(); page.wait_for_timeout(500); soll("steht", ort(), a); ton("suspended"); soll("Menü bleibt zu", ev("document.getElementById('menu').hidden")); soll("Tasten losgelassen", ev("Object.values(T.keys).some(v => v)"), False)
    page.click("#blatt button >> text=Weiter"); soll("Weiter schließt", offen(), False); page.wait_for_timeout(500); n = ort(); soll("halb geladener Sprung geht nicht los", ev("!T.P.air")); soll("fährt weiter, kein Neustart", n != a and abs(n[0] - a[0]) + abs(n[1] - a[1]) < 60); ton("running")
    page.keyboard.press("Escape"); soll("Esc hält an", offen()); soll("Fokus auf Weiter", ev("document.activeElement.textContent"), "Weiter"); page.keyboard.press("Escape"); soll("Esc fährt weiter", offen(), False)
    page.keyboard.press("Escape"); page.keyboard.press("Space"); soll("Leertaste fährt weiter", offen(), False); page.wait_for_timeout(200); soll("Leertaste lädt keinen Sprung", ev("!T.P.air && !(T.P.hz > 0) && !T.keys.Space"))
    # Tab gewechselt oder Handy gesperrt
    ev("() => { Object.defineProperty(document, 'hidden', { get: () => window.weg, configurable: true }); window.weg = true; document.dispatchEvent(new Event('visibilitychange')); }"); soll("im Hintergrund angehalten", offen()); ton("suspended")
    ev("() => { window.weg = false; document.dispatchEvent(new Event('visibilitychange')); }"); page.wait_for_timeout(200); soll("wartet nach der Rückkehr", offen()); soll("Ton wartet auch", ev("T.snd.x.state"), "suspended")
    ev("T.punkte(500)"); page.click("#blatt button >> text=Ins Menü"); soll("Menü offen", ev("T.wizard.step === 'haupt' && !document.getElementById('menu').hidden")); soll("Blatt weg", offen(), False); ton("running")
    # Im Menü pausiert nichts, der Ton schweigt trotzdem im Hintergrund
    ev("() => { window.weg = true; document.dispatchEvent(new Event('visibilitychange')); }"); soll("kein Blatt im Menü", offen(), False); ton("suspended"); ev("() => { window.weg = false; document.dispatchEvent(new Event('visibilitychange')); }"); ton("running")
    # Ton aus bleibt aus
    page.click("#go"); page.wait_for_function("document.getElementById('menu').hidden"); page.click("#bs"); soll("stumm", ev("T.snd.m.gain.value"), 0)
    page.reload(); page.wait_for_function("window.T", timeout=120_000); soll("nach dem Neuladen stumm", ev("[T.snd.muted, getComputedStyle(document.getElementById('sw')).opacity].join()"), "true,0"); ev("T.play()"); page.click("#bs"); soll("wieder laut", ev("[T.snd.muted, JSON.parse(localStorage.getItem('luv-cfg')).stumm].join()"), "false,false")
    for w, h in ((320, 568), (390, 664), (667, 331), (844, 390), (1280, 720)):
        page.set_viewport_size({"width": w, "height": h}); r = ev("() => { T.pause(); const r = [...document.querySelectorAll('#blatt h1, #blatt button')].map(e => e.getBoundingClientRect()), ok = r.every(q => q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight); document.querySelector('#blatt button').click(); return ok; }"); soll(f"Blatt im Bild {w}x{h}", r)
    page.context.close(); print("Pause und Ton geprüft")


TAG = """async () => { const m = await import('/js/tagesfahrt.js'); return m.tagVon(); }"""
# Fährt nicht, sondern setzt den Fahrer auf die Boje. So hängt nichts am Können des Autopiloten
BOJE = """n => { const o = []; for (let i = 0; i < n; i++) { const b = T.buoy.position; o.push([+b.x.toFixed(2), +b.z.toFixed(2)]); T.P.x = b.x + Math.random() * 6; T.P.z = b.z; T.advance(1 / 60); } return o; }"""


def tagesfahrt(b, serve, errors):
    def soll(was, ist, wert=True):
        if ist != wert: errors.append(f"Tagesfahrt, {was}: {ist} statt {wert}")
    page = oeffne(b, serve, errors, "Tagesfahrt", vorher="navigator.share = async d => { window.geteilt = d.text; }", uhr="2026-12-31T15:00:00"); ev = page.evaluate
    step = lambda: ev("T.wizard.step"); blatt = lambda: ev("!document.getElementById('blatt').hidden"); t = ev(TAG); soll("Tag", [t["key"], t["cfg"]["sport"]], ["2026-12-31", "kite"])
    # Eigene Einstellungen, die danach wieder gelten müssen
    ev("Object.assign(T.cfg, { sport: 'wing', spot: 'gold', wind: 12, light: 'grau', dir: 90 }), T.setup(), T.wizard.show('haupt')"); mein = ev("({ ...T.cfg })")
    soll("Kachel", "Kitesurfen, Brouwersdam" in page.inner_text("#wb [data-go=tag]")); page.click("#wb [data-go=tag]"); soll("Seite", step(), "tag"); text = page.inner_text("#wb"); soll("Aufgaben auf der Seite", [a["text"] for a in t["aufgaben"] if a["text"] not in text], []); soll("Datum", "31. Dezember" in text); soll("Knopf", page.inner_text("#go"), "Losfahren")
    page.click("#wback"); soll("Zurück", step(), "haupt"); page.click("#wb [data-go=tag]"); page.click("#go"); page.wait_for_function("T.fahrt")
    soll("Einstellungen des Tages", ev("({ ...T.cfg })") | t["cfg"] == ev("({ ...T.cfg })")); soll("kein Anflug", ev("!T.fly")); soll("Material", ev("T.slots().map(t => t.id)"), [i for i in t["tricks"] if i != "l"])
    ev("T.hud(1)"); soll("Uhr am Anfang", page.inner_text("#uhr"), "2:00"); ev("() => { for (let i = 0; i < 90; i++) T.advance(1 / 60); T.hud(1); }"); soll("Uhr läuft", page.inner_text("#uhr"), "1:59"); soll("Aufgaben im Bild", ev("document.querySelectorAll('#auf li').length"), 3)
    page.click("#bs"); page.click("#bs"); soll("gespeichert bleibt das Eigene", ev("(({ sport, spot, wind }) => [sport, spot, wind])(JSON.parse(localStorage.getItem('luv-cfg')))"), ["wing", "gold", 12])
    # Kurs: gleich, auch wenn der Zufall und der Fahrer andere Wege gehen
    lauf = lambda: ev("t => { T.tagesfahrt(t); }", t) or ev(BOJE, 7); a = lauf(); ev("() => { for (let i = 0; i < 37; i++) Math.random(); }"); soll("gleicher Bojenkurs", lauf(), a); soll("sieben verschiedene Bojen", len({tuple(p) for p in a}), 7)
    ev("t => T.tagesfahrt(t)", t); soll("neu gestartet", ev("[T.score, T.fahrt.bojen, T.fahrt.uhr]"), [0, 0, "2:00"])
    ev(BOJE, 4); s = ev("T.score"); ev(BOJE, 1); ev("T.hud(1)"); soll("Aufgabe geschafft: Bonus", 500 < ev("T.score") - s < 760); soll("Meldung", "Aufgabe geschafft" in page.inner_text("#tip")); soll("abgehakt", ev("[...document.querySelectorAll('#auf li')].map(l => l.className)"), ["ok", "", ""])
    # Pause zeigt den Stand, Weiter setzt fort
    page.click("#bm"); soll("Pause mit Uhr", "noch 2:00" in page.inner_text("#blatt") or "noch 1:59" in page.inner_text("#blatt")); soll("Pause mit Aufgaben", ev("document.querySelectorAll('#blatt li').length"), 3); soll("Knöpfe in der Pause", ev("[...document.querySelectorAll('#blatt button')].map(b => b.textContent)"), ["Weiter", "Von vorn", "Ins Menü"]); page.click("#blatt button >> text=Weiter"); soll("fährt weiter", [blatt(), ev("T.fahrt.bojen")], [False, 5])
    # Der letzte Sprung zählt noch, danach kommt das Ergebnis genau einmal
    ev("() => { for (let i = 0; i < 400; i++) T.advance(1 / 60); T.keys.Space = 1; for (let i = 0; i < T.gruen; i++) T.advance(1 / 60); T.keys.Space = 0; for (let i = 0; i < 100 && !T.P.air; i++) T.advance(1 / 60); for (let i = 0; i < 12; i++) T.advance(1 / 60); T.fahrt.rest = 0.02; T.advance(1 / 60); T.advance(1 / 60); }"); soll("wartet auf die Landung", [blatt(), ev("T.fahrt.uhr")], [False, "0:00"])
    ev("() => { for (let i = 0; i < 1200 && document.getElementById('blatt').hidden; i++) T.advance(1 / 60); }"); soll("Ergebnis", blatt()); p1 = ev("T.score"); r = ev("JSON.parse(localStorage.getItem('luv-tag'))"); soll("Rekord gespeichert", [r["key"], r["punkte"], r["versuche"]], ["2026-12-31", p1, 1])
    soll("Knöpfe am Ende", ev("[...document.querySelectorAll('#blatt button')].map(b => b.textContent)"), ["Teilen", "Nochmal", "Ins Menü"]); soll("Punkte im Blatt", f"{p1:,}".replace(",", ".") + " Punkte" in page.inner_text("#blatt")); ev("document.querySelector('#blatt button').click()"); soll("sofortiger Druck zählt nicht", ev("window.geteilt === undefined")); soll("kein Rekord fürs freie Fahren", ev("T.best.kite?.punkte"), None)
    page.wait_for_timeout(750); page.click("#blatt button >> text=Teilen"); page.wait_for_function("window.geteilt"); g = ev("window.geteilt"); soll("Text zum Teilen", all(w in g for w in ("Tagesfahrt 31.12.", "Kitesurfen, Brouwersdam, 18 Knoten", "[x] 5 Bojen", "http://game.test/#tag"))); print(g)
    ev("() => { navigator.share = undefined; }"); page.click("#blatt button >> text=Teilen"); page.wait_for_selector("#blatt textarea"); soll("Kontextmenü zum Kopieren nur im Text", ev("['#blatt textarea', '#c'].map(q => document.querySelector(q).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))"), [True, False]); soll("Text von Hand kopieren", ev("document.querySelector('#blatt textarea').value"), g)
    for w, h in ((320, 568), (390, 664), (667, 331), (844, 390), (1280, 720)): # auch mit dem Textfeld ist alles erreichbar
        page.set_viewport_size({"width": w, "height": h}); soll(f"Blatt {w}x{h}", ev("() => { const B = document.getElementById('blatt'); return [...B.querySelectorAll('h1, p, li, button, textarea')].every(e => { const q = e.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth && q.top + B.scrollTop >= 0 && q.bottom + B.scrollTop <= B.scrollHeight + 1; }); }"))
    # Leertaste noch vom Sprung gehalten: Die Wiederholung drückt keinen Knopf, auch nicht nach der Sperre
    page.click("#blatt button >> text=Nochmal"); page.wait_for_function("T.fahrt.rest > 119"); page.keyboard.down("Space"); ev("() => { T.fahrt.rest = 0.01; T.advance(1 / 60); }"); soll("Ergebnis mit gehaltener Taste", blatt()); page.wait_for_timeout(750)
    for _ in range(4): page.keyboard.down("Space")
    page.keyboard.up("Space"); soll("gehaltene Taste drückt keinen Knopf", [blatt(), ev("!!document.querySelector('#blatt textarea')")], [True, False]); page.keyboard.press("Enter"); page.wait_for_selector("#blatt textarea")
    page.set_viewport_size({"width": 390, "height": 664}); page.click("#blatt button >> text=Nochmal"); page.wait_for_function("T.fahrt.rest > 119"); soll("Nochmal", [blatt(), ev("T.score"), ev("T.fahrt.bojen")], [False, 0, 0])
    ev("() => { T.fahrt.rest = 0.01; T.advance(1 / 60); }"); soll("schlechter ist kein Rekord", "Dein Rekord heute: " + f"{p1:,}".replace(",", ".") in page.inner_text("#blatt")); page.wait_for_timeout(750); page.click("#blatt button >> text=Ins Menü"); soll("eigene Einstellungen zurück", ev("({ ...T.cfg })"), mein); soll("Startseite", [step(), ev("T.fahrt")], ["haupt", None]); soll("Rekord auf der Kachel", "Dein Rekord" in page.inner_text("#wb [data-go=tag]"))
    ev("T.hud(1)"); soll("Uhr nur in der Tagesfahrt", ev("[document.getElementById('uhr').hidden, document.getElementById('auf').hidden]"), [True, True])
    # Abbruch: kein Ergebnis, das Eigene kommt zurück
    ev("t => T.tagesfahrt(t)", t); page.click("#bm"); page.click("#blatt button >> text=Ins Menü"); soll("Abbruch", [ev("({ ...T.cfg })") == mein, ev("JSON.parse(localStorage.getItem('luv-tag')).versuche")], [True, 3])
    # Zeit läuft am Ende eines Sturzes ab oder jemand hält dort an: Die Blende verdeckt weder das Blatt noch die nächste Fahrt
    dunkel = "() => [document.getElementById('fade').style.opacity === '1', !!(document.getElementById('fade').compareDocumentPosition(document.getElementById('blatt')) & 4)]"
    sturz = "t => { T.tagesfahrt(t); for (let i = 0; i < 120; i++) T.advance(1 / 60); T.crash('Test'); for (let i = 0; i < 900 && T.dead > 0.2; i++) T.advance(1 / 60); return T.dead > 0; }"
    soll("Sturz", ev(sturz, t)); ev("() => { T.fahrt.rest = 0.01; T.advance(1 / 60); }"); soll("Ergebnis nach Sturz", blatt()); soll("Blatt liegt über der Blende", ev(dunkel)[1]); page.wait_for_timeout(750); page.click("#blatt button >> text=Nochmal"); page.wait_for_function("T.fahrt.rest > 119"); soll("Nochmal nach Sturz ist hell", ev(dunkel)[0], False)
    ev(sturz, t); page.click("#bm"); page.click("#blatt button >> text=Ins Menü"); soll("Menü nach Sturz ist hell", ev(dunkel)[0], False)
    # iPhone: Ton startet nur im Tipp selbst, nicht erst nach dem Laden des Reviers
    soll("Ton startet sofort", ev("() => { let n = 0; const s = T.snd.start; T.snd.start = function (...a) { n++; return s.apply(this, a); }; const p = T.tagLos(); T.snd.start = s; return p.then(() => n); }"), 1); page.click("#bm"); page.click("#blatt button >> text=Ins Menü")
    # Aufgaben im Bild überdecken nichts, in jeder Größe
    for w, h in ((320, 568), (390, 664), (430, 850), (667, 331), (844, 390), (1280, 720)):
        page.set_viewport_size({"width": w, "height": h}); r = ev("""t => { T.tagesfahrt(t); for (let i = 0; i < 600; i++) T.advance(1 / 60); document.getElementById('tip').style.opacity = 0; T.hud(20); T.hud(1); const q = i => document.getElementById(i).getBoundingClientRect(), a = q('auf'), o = []; if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight || a.width < 40) o.push('außerhalb');
          for (const i of ['v', 'sub', 'map', 'tr', 'stick', 'act', 'pump', 'wk', 'lp']) { const b = q(i); if (b.width && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) o.push(i); } return o; }""", t); soll(f"Aufgaben {w}x{h}", r, [])
    page.context.close()
    # Link aus der Vereinsgruppe: führt nach dem Intro direkt zur Tagesfahrt
    page = oeffne(b, serve, errors, "Tagesfahrt, Link", hash="#tag", uhr="2027-01-01T09:00:00", bereit="document.getElementById('menu').dataset.step", reduced_motion="reduce"); soll("Link öffnet die Seite", page.evaluate("document.getElementById('menu').dataset.step"), "tag"); soll("Freitag Wingfoil", "Wingfoil, " in page.text_content("#wb")); page.context.close(); print("Tagesfahrt geprüft")


# Autopilot: Bojen, Höhe und Tempo jeder Aufgabe sind auf jedem Revier zu schaffen
PILOT = """([tag, ziel]) => { T.R.render = () => {}; const D = 1 / 60, wr = a => Math.atan2(Math.sin(a), Math.cos(a)), cl = x => Math.max(-1, Math.min(1, x)), sport = tag.cfg.sport, o = { bojen: 0, kmh: 0, hoch: 0, sturz: 0 }; let war = 0;
  T.tagesfahrt(tag); const f = T.fahrt; for (let i = 0; i < 7100 && f.rest > 0.5; i++) { const b = T.buoy.position, P = T.P; let z = Math.atan2(b.x - P.x, b.z - P.z); const w = Math.atan2(T.W.x, T.W.z), a = wr(z - w); T.inp.ax = cl(-(cl(a / 1.95) * 1.95 - wr(P.yaw - w)) * 2.2); /* immer über Lee drehen, nicht höher als 112° */ if (sport === 'wing') T.inp.pb = P.foil < 0.5 && (P.dk || 0) < 0.4; T.advance(D); if (T.dead > 0 && !war) o.sturz++; war = T.dead > 0; }
  o.bojen = f.bojen; o.kmh = Math.round(f.tempo); T.inp.ax = 0; T.inp.btn = false;
  for (const w of [540, 760, 1000]) { if (o.hoch >= ziel) break; T.tagesfahrt(tag); for (let i = 0; i < w; i++) { if (sport === 'wing') T.inp.pb = T.P.foil < 0.5 && (T.P.dk || 0) < 0.4; T.advance(D); } T.inp.pb = false; T.keys.Space = 1; for (let i = 0; i < T.gruen; i++) T.advance(D); T.keys.Space = 0; for (let i = 0; i < 1000 && (i < 100 || T.P.air); i++) T.advance(D); o.hoch = Math.max(o.hoch, T.fahrt.hoch); }
  return o; }"""


def tagesfahrt2(b, serve, errors, sportarten):
    page = oeffne(b, serve, errors, "Tagesfahrt"); orte = page.evaluate("""async S => { const m = await import('/js/tagesfahrt.js'), o = {}; for (let i = 0; i < 400; i++) { const t = m.tagVon(new Date(2026, 11, 26 + i)); if (S.includes(t.cfg.sport)) (o[t.cfg.sport + ' ' + t.cfg.spot] ||= { tag: t, ziel: m.ZIELE(t.cfg) }); } return Object.entries(o); }""", sportarten)
    for name, x in orte:
        z = x["ziel"]; r = page.evaluate(PILOT, [x["tag"], z["hoehe"]]); print(f"{name} {x['tag']['cfg']['wind']} kn: {r['bojen']} Bojen (Aufgabe {z['bojen']}), {r['kmh']} km/h ({z['tempo']}), {r['hoch']} m ({z['hoehe']}), {r['sturz']} Stürze", flush=True)
        if r["bojen"] < z["bojen"] or r["kmh"] < z["tempo"] or r["hoch"] < z["hoehe"]: errors.append(f"Tagesfahrt {name}: Aufgabe nicht zu schaffen {r}")
    page.context.close()


def offline(b, errors, root):
    """Mit echtem Server, denn der Service Worker braucht localhost: erster Besuch, Netz weg, sehr langsames Netz, neue Fassung, installierte App."""
    import http.server, json, struct, threading, time
    def soll(was, ist, wert=True):
        if ist != wert: errors.append(f"Offline, {was}: {ist} statt {wert}")
    neu, lahm, port, regel = {}, threading.Event(), [0], [lambda pfad: 0]; alt = (root / "index.html").stat().st_mtime # regel: Sekunden Verzögerung, unter null reißt die Verbindung ab
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a): super().__init__(*a, directory=str(root))
        def log_message(self, *a): pass
        def end_headers(self): self.send_header("Cache-Control", "max-age=600"); super().end_headers() # wie GitHub Pages. Sonst schätzt der Browser aus dem Alter der Datei, wie lange er sie ohne Nachfrage wiederverwendet
        def do_GET(self):
            if lahm.is_set(): time.sleep(25); return # Netz da, aber es kommt nichts an
            w = regel[0](self.path)
            if w < 0: self.close_connection = True; return
            time.sleep(w); f = neu.get(self.path.split("?")[0])
            if f is None: return super().do_GET()
            self.send_response(200); self.send_header("Content-Type", "text/html" if self.path == "/" else "text/javascript"); self.send_header("Content-Length", str(len(f))); self.send_header("Last-Modified", self.date_time_string(alt + 3600)); # spätere Fassung
            self.end_headers(); self.wfile.write(f)
    class S(http.server.ThreadingHTTPServer): daemon_threads = True; block_on_close = False
    def an():
        s = S(("127.0.0.1", port[0]), H); port[0] = s.server_address[1]; threading.Thread(target=s.serve_forever, daemon=True).start(); return s
    def aus(s): s.shutdown(); s.server_close()
    def fenster(vorher=None):
        c = b.new_context(viewport={"width": 390, "height": 664}, has_touch=True, is_mobile=True, reduced_motion="reduce"); g = c.new_page(); g.set_default_timeout(60_000); g.on("pageerror", lambda e: errors.append(f"Offline: {e}")); g.add_init_script("HTMLCanvasElement.prototype.getContext = (o => function (a, ...r) { const g = o.call(this, a, ...r); if (g && /webgl/.test(a)) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) g[k] = () => {}; return g; })(HTMLCanvasElement.prototype.getContext);" + (vorher or "")); return g # Zeichnen kostet hier nur Zeit
    def lade(g, wohin=None):
        t = time.time(); g.goto(f"http://127.0.0.1:{port[0]}/", wait_until="commit") if wohin is None else g.reload(wait_until="commit"); g.wait_for_function("document.getElementById('menu')?.dataset.step === 'haupt'"); return time.time() - t
    lager = "async () => (await (await caches.open('luv-2')).keys()).map(r => new URL(r.url).pathname)"; 
    def warte(g, n): # wait_for_function wartet nicht auf Promises
        for _ in range(120):
            da = g.evaluate(lager)
            if not (fehlt := [x for x in n if x not in da]): return da
            g.wait_for_timeout(250)
        errors.append(f"Offline, nicht gespeichert: {fehlt}"); return da
    # Manifest, Symbole und Vorschaubild
    seite = (root / "index.html").read_text(encoding="utf-8"); m = json.loads((root / "manifest.webmanifest").read_text(encoding="utf-8")); soll("Manifest", [m["name"], m["display"], m["start_url"], m["background_color"]], ["Luv und Lee", "standalone", "./", "#0e2a47"])
    for i in m["icons"]:
        if i["src"].endswith(".png"): soll(i["src"], "x".join(map(str, struct.unpack(">II", (root / i["src"]).read_bytes()[16:24]))), i["sizes"])
    soll("Vorschaubild", 'property="og:image" content="https://luvundlee.nordbriselabs.de/assets/teilen.jpg"' in seite and 20_000 < (root / "assets/teilen.jpg").stat().st_size < 300_000)
    s = an(); g = fenster(); lade(g); da = warte(g, ["/", "/js/game.js", "/js/lib/three.module.min.js", "/js/intro.js", "/assets/rider.bin", "/assets/schrift/space-grotesk.woff2", "/assets/spots/lauterbourg.bin", "/assets/spots/lauterbourg_fein.jpg", "/assets/spots/karten.png"]); soll("im Browser nur die besuchten Reviere", [x for x in da if x.endswith(".bin") and "spots" in x], ["/assets/spots/lauterbourg.bin"])
    aus(s); print(f"ohne Netz nach {lade(g, 1):.1f} s im Menü"); g.click("#go"); g.wait_for_function("document.getElementById('menu').hidden"); soll("Revier ohne Netz", g.evaluate("JSON.parse(localStorage.getItem('luv-cfg') || '{}').spot ?? 'lauterbourg'"), "lauterbourg")
    lade(g, 1); g.click("#wb [data-go=spot]"); g.click("#wb [data-k=spot][data-v=gold]"); g.wait_for_function("document.getElementById('hint').textContent.includes('Verbindung')")
    # Neue Fassung: Seite und Skripte tragen eine Nummer. Ohne Netz dürfen nie Dateien zweier Fassungen aufeinandertreffen
    fassung = lambda: [g.title(), g.evaluate("window.FASSUNG ?? 1")]; EINS, ZWEI = ["Luv und Lee", 1], ["Fassung 2", 2]
    neu["/"] = seite.replace("<title>Luv und Lee</title>", "<title>Fassung 2</title>").encode(); neu["/js/ohnenetz.js"] = (root / "js/ohnenetz.js").read_bytes() + b"\nwindow.FASSUNG = 2;\n"
    s = an(); regel[0] = lambda p: 6 if p == "/" else 0; lade(g, 1); soll("Seite kommt zu spät: alles bleibt alt", fassung(), EINS); g.click("#go"); g.wait_for_timeout(4500); aus(s); lade(g, 1); soll("danach ohne Netz", fassung(), EINS)
    s = an(); regel[0] = lambda p: 0 if p == "/" else -1; lade(g, 1); soll("Verbindung reißt nach der Seite ab", g.title(), "Fassung 2"); g.wait_for_timeout(3500); aus(s); lade(g, 1); soll("nach dem Abriss ohne Netz", fassung(), EINS)
    s = an(); regel[0] = lambda p: 0; lade(g, 1); soll("neue Fassung kommt sofort", fassung(), ZWEI)
    for _ in range(40):
        if "Fassung 2" in g.evaluate("async () => (await (await (await caches.open('luv-2')).match(location.href))?.text()) || ''"): break
        g.wait_for_timeout(250)
    g.wait_for_timeout(500); aus(s); lade(g, 1); soll("neue Fassung auch ohne Netz", fassung(), ZWEI)
    s = an(); lahm.set(); t = lade(g, 1); print(f"lahmes Netz: nach {t:.1f} s im Menü"); soll("lahmes Netz hält nicht auf", t < 20); lahm.clear(); neu.clear(); g.context.close()
    # Tagesfahrt bei langsamem Netz: Es steht da, dass geladen wird, und Zurück geht jederzeit
    g = fenster(); g.clock.set_fixed_time("2026-12-31T15:00:00"); regel[0] = lambda p: 3 if "brouwersdam" in p else 0; lade(g); g.click("#wb [data-go=tag]"); g.click("#go"); soll("Ladehinweis", "wird geladen" in g.inner_text("#hint")); g.click("#wback"); soll("nach Zurück nicht gesperrt", g.is_enabled("#go")); g.wait_for_timeout(3500); soll("bleibt im Menü", g.is_visible("#menu"))
    g.click("#wb [data-go=tag]"); g.click("#go"); g.wait_for_selector("#uhr", state="visible"); regel[0] = lambda p: 0; g.context.close()
    # Vorrat: Auch als App lädt nur das gewählte Revier. Der Knopf holt den Rest, übersteht einen Abriss und macht dort weiter
    g = fenster("const mm = matchMedia; window.matchMedia = q => q.includes('standalone') ? { matches: true } : mm(q);"); lade(g); warte(g, ["/assets/spots/karten.png", "/assets/spots/lauterbourg.bin"]); g.wait_for_timeout(1500); soll("als App nur das gewählte Revier", [x for x in g.evaluate(lager) if x.endswith(".bin") and "spots" in x], ["/assets/spots/lauterbourg.bin"])
    bis = lambda t: g.wait_for_function("t => document.getElementById('offline')?.innerText.includes(t)", arg=t); g.click("#wb [data-go=spot]"); bis("fehlen 8 Reviere, rund 14 MB")
    regel[0] = lambda p: -1 if "reschensee" in p else 0.3 if "spots" in p else 0; g.click("#offline");
    bis("von 9 Revieren geladen"); g.click("#wback"); g.click("#wb [data-go=spot]"); bis("Lädt für offline"); bis("nicht geklappt"); n = len([x for x in g.evaluate(lager) if x.endswith("_fern.jpg")]); soll("Abriss: Teil ist da", 1 < n < 9)
    regel[0] = lambda p: 0; g.click("#offline"); bis("Alle Reviere sind offline dabei"); da = warte(g, [f"/assets/spots/{k}{e}" for k in ("lauterbourg", "brouwersdam", "gold", "epplesee", "ellenbogen", "reschensee", "plobsheim", "kapstadt", "maasvlakte") for e in (".bin", ".jpg", "_fern.jpg", "_fein.jpg")]); print(f"Vorrat: {len(da)} Dateien gespeichert"); aus(s); lade(g, 1); g.click("#wb [data-go=spot]"); g.click("#wb [data-k=spot][data-v=gold]"); g.wait_for_function("document.getElementById('menu').dataset.step === 'haupt'"); soll("nie geöffnetes Revier ohne Netz", "Gold" in g.inner_text("#wb")); g.context.close()


# Angebot des Browsers zum Installieren, wie es Chrome und Edge schicken. prompt() darf je Angebot nur einmal laufen
ANGEBOT = """window.gefragt = 0; window.anbieten = () => { const e = new Event('beforeinstallprompt', { cancelable: true }); let n = 0;
  e.prompt = async () => { if (n++) throw new Error('prompt() zweimal'); window.gefragt++; }; e.userChoice = new Promise(f => { window.waehle = outcome => f({ outcome }); }); dispatchEvent(e); return e.defaultPrevented; };"""
FRUEH = "document.addEventListener('readystatechange', () => { if (document.readyState === 'interactive') window.frueh = anbieten(); });" # die Seite steht, die Module laufen noch nicht
IPHONE = "Object.defineProperty(navigator, 'standalone', { value: %s });"
APP = "const mm = matchMedia; window.matchMedia = q => q.includes('standalone') ? { matches: true } : mm(q);"


def installieren(b, serve, errors):
    """Eintrag „Als App installieren“ im Startmenü: Android und PC bekommen den Dialog des Browsers, das iPhone eine Anleitung."""
    def soll(was, ist, wert=True):
        if ist != wert: errors.append(f"Installieren, {was}: {ist} statt {wert}")
    def seite(vorher, **k):
        g = oeffne(b, serve, errors, "Installieren", vorher=ANGEBOT + vorher, **k); g.set_default_timeout(8000); g.evaluate("T.menu(), T.wizard.show('haupt')"); return g
    da = lambda: g.is_visible("#wi"); offen = lambda: g.is_visible("#blatt")
    # Android und PC
    g = seite(""); soll("ohne Angebot kein Eintrag", da(), False); soll("Angebot angenommen", g.evaluate("anbieten()")); soll("Eintrag da", da()); soll("Text", g.inner_text("#wi"), "Als App installieren")
    g.evaluate("(document.getElementById('wi').click(), document.getElementById('wi').click())"); g.wait_for_timeout(100); soll("Dialog genau einmal", g.evaluate("gefragt"), 1); soll("keine Anleitung", offen(), False)
    g.evaluate("waehle('dismissed')"); g.wait_for_timeout(100); soll("abgelehnt, Angebot verbraucht", da(), False); g.evaluate("anbieten()"); soll("neues Angebot", da()); g.click("#wi"); soll("fragt wieder", g.evaluate("gefragt"), 2)
    g.evaluate("anbieten(), T.wizard.show('wind')"); soll("nur auf der Startseite", da(), False); g.evaluate("T.wizard.show('haupt')"); soll("zurück auf der Startseite", da()); g.evaluate("dispatchEvent(new Event('appinstalled'))"); soll("über die Adresszeile installiert", da(), False); g.context.close()
    g = seite(FRUEH); soll("Angebot vor den Modulen", [g.evaluate("frueh"), da()], [True, True]); g.click("#wi"); soll("frühes Angebot fragt", g.evaluate("gefragt"), 1); g.context.close()
    # Schon als App geöffnet
    g = seite(APP); g.evaluate("anbieten()"); soll("als App unter Android und am PC", da(), False); g.context.close()
    g = seite(IPHONE % "true"); soll("als App auf dem iPhone", da(), False); g.context.close()
    # iPhone: Anleitung statt Dialog
    g = seite(IPHONE % "false"); soll("Eintrag auf dem iPhone", da()); g.click("#wi"); soll("Anleitung", [offen(), g.inner_text("#blatt h1"), g.locator("#blatt ol li").count()], [True, "Als App installieren", 3])
    text = g.inner_text("#blatt"); soll("Schritte", [w for w in ("„Teilen“", "„Zum Home-Bildschirm“", "„Hinzufügen“", "Level") if w not in text], []); soll("Menü darunter gesperrt", g.evaluate("document.getElementById('menu').inert"))
    g.keyboard.press("Escape"); soll("Esc schließt", [offen(), g.evaluate("document.getElementById('menu').inert"), g.evaluate("document.activeElement.id")], [False, False, "wi"]); g.click("#wi"); g.click("#blatt button"); soll("Knopf schließt", offen(), False)
    for w, h in ((320, 568), (390, 664), (667, 331), (844, 390), (1280, 720)):
        g.set_viewport_size({"width": w, "height": h}); g.evaluate("T.wizard.show('haupt')")
        r = g.evaluate("""() => { const q = [...document.querySelectorAll('#recht>*')].map(e => [e.textContent, e.getBoundingClientRect()]), m = document.getElementById('menu'), o = [];
          for (const [t, a] of q) { if (a.left < 0 || a.right > innerWidth) o.push(t + ' ragt heraus'); for (const [u, c] of q) if (t < u && a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom) o.push(t + ' auf ' + u); }
          if (m.scrollWidth > m.clientWidth) o.push('Menü zu breit'); const w = q.find(x => x[0].startsWith('Als App'))[1], v = q.at(-1)[1]; if (Math.abs(w.top - v.top) > 2) o.push('nicht in der Zeile mit der Version'); return o; }"""); soll(f"Fußzeile {w}x{h}", r, [])
        g.click("#wi"); soll(f"Anleitung im Bild {w}x{h}", g.evaluate("[...document.querySelectorAll('#blatt h1, #blatt li, #blatt button')].map(e => e.getBoundingClientRect()).every(q => q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight)")); g.click("#blatt button")
    # Danach fährt es sich normal: Esc hält an, statt eine alte Anleitung zu schließen
    g.click("#go"); g.wait_for_function("document.getElementById('menu').hidden"); g.evaluate("T.play()"); g.keyboard.press("Escape"); soll("Pause geht noch", g.inner_text("#blatt h1"), "Pause"); g.context.close(); print("Installieren geprüft")


def sprache(b, serve, errors):
    """Ein englischer Browser startet auf Englisch, der Knopf im Menü schaltet um, und die Wahl bleibt."""
    def soll(was, ist, wert=True):
        if ist != wert: errors.append(f"Sprache, {was}: {ist} statt {wert}")
    page = oeffne(b, serve, errors, "Sprache", locale="en-US"); titel = lambda: page.inner_text("#wt"); soll("englischer Browser", titel(), "What do you ride?"); soll("feste Texte", page.inner_text("#wq"), "Credits")
    page.evaluate("Object.assign(T.cfg, { sport: 'kite', spot: 'gold', wind: 18, start: 'wasser' }), T.play(), T.hud(1)"); soll("Meldung", "18 knots of wind" in page.evaluate("T.msg()")); soll("Knopf", page.inner_text("#act"), "Jump"); page.evaluate("T.menu()")
    for knopf, neu in (("Deutsch", "Was fährst du?"), ("English", "What do you ride?")):
        soll("Knopf heißt", page.inner_text("#wl"), knopf); page.click("#wl"); page.wait_for_function("t => window.T && document.getElementById('wt').textContent === t", arg=neu, timeout=120_000)
    page.context.close(); page = oeffne(b, serve, errors, "Sprache", locale="de-AT"); soll("deutscher Browser", page.inner_text("#wt"), "Was fährst du?"); page.context.close(); print("Sprache geprüft")
