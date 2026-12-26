"""Alles rund um die Fahrt: Pause, Ton, Tagesfahrt und Spielen ohne Netz. Gestartet von tests/play.py mit --teil pause, tagesfahrt, tagesfahrt2 oder offline."""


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
    ev("() => { navigator.share = undefined; }"); page.click("#blatt button >> text=Teilen"); page.wait_for_selector("#blatt textarea"); soll("Text von Hand kopieren", ev("document.querySelector('#blatt textarea').value"), g)
    for w, h in ((320, 568), (390, 664), (667, 331), (844, 390), (1280, 720)): # auch mit dem Textfeld ist alles erreichbar
        page.set_viewport_size({"width": w, "height": h}); soll(f"Blatt {w}x{h}", ev("() => { const B = document.getElementById('blatt'); return [...B.querySelectorAll('h1, p, li, button, textarea')].every(e => { const q = e.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth && q.top + B.scrollTop >= 0 && q.bottom + B.scrollTop <= B.scrollHeight + 1; }); }"))
    page.set_viewport_size({"width": 390, "height": 664}); page.click("#blatt button >> text=Nochmal"); page.wait_for_function("T.fahrt.rest > 119"); soll("Nochmal", [blatt(), ev("T.score"), ev("T.fahrt.bojen")], [False, 0, 0])
    ev("() => { T.fahrt.rest = 0.01; T.advance(1 / 60); }"); soll("schlechter ist kein Rekord", "Dein Rekord heute: " + f"{p1:,}".replace(",", ".") in page.inner_text("#blatt")); page.wait_for_timeout(750); page.click("#blatt button >> text=Ins Menü"); soll("eigene Einstellungen zurück", ev("({ ...T.cfg })"), mein); soll("Startseite", [step(), ev("T.fahrt")], ["haupt", None]); soll("Rekord auf der Kachel", "Dein Rekord" in page.inner_text("#wb [data-go=tag]"))
    ev("T.hud(1)"); soll("Uhr nur in der Tagesfahrt", ev("[document.getElementById('uhr').hidden, document.getElementById('auf').hidden]"), [True, True])
    # Abbruch: kein Ergebnis, das Eigene kommt zurück
    ev("t => T.tagesfahrt(t)", t); page.click("#bm"); page.click("#blatt button >> text=Ins Menü"); soll("Abbruch", [ev("({ ...T.cfg })") == mein, ev("JSON.parse(localStorage.getItem('luv-tag')).versuche")], [True, 2])
    # Aufgaben im Bild überdecken nichts, in jeder Größe
    for w, h in ((320, 568), (390, 664), (430, 850), (667, 331), (844, 390), (1280, 720)):
        page.set_viewport_size({"width": w, "height": h}); r = ev("""t => { T.tagesfahrt(t); for (let i = 0; i < 600; i++) T.advance(1 / 60); document.getElementById('tip').style.opacity = 0; T.hud(20); T.hud(1); const q = i => document.getElementById(i).getBoundingClientRect(), a = q('auf'), o = []; if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight || a.width < 40) o.push('außerhalb');
          for (const i of ['v', 'sub', 'map', 'tr', 'stick', 'act', 'pump', 'wk', 'lp']) { const b = q(i); if (b.width && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) o.push(i); } return o; }""", t); soll(f"Aufgaben {w}x{h}", r, [])
    page.context.close()
    # Link aus der Vereinsgruppe: führt nach dem Intro direkt zur Tagesfahrt
    page = oeffne(b, serve, errors, "Tagesfahrt, Link", hash="#tag", uhr="2027-01-01T09:00:00", bereit="document.getElementById('menu').dataset.step", reduced_motion="reduce"); soll("Link öffnet die Seite", page.evaluate("document.getElementById('menu').dataset.step"), "tag"); soll("Freitag SUP", "SUP, " in page.text_content("#wb")); page.context.close(); print("Tagesfahrt geprüft")


# Autopilot: Bojen, Höhe und Tempo jeder Aufgabe sind auf jedem Revier zu schaffen
PILOT = """([tag, ziel]) => { T.R.render = () => {}; const D = 1 / 60, wr = a => Math.atan2(Math.sin(a), Math.cos(a)), cl = x => Math.max(-1, Math.min(1, x)), sport = tag.cfg.sport, o = { bojen: 0, kmh: 0, hoch: 0, sturz: 0 }; let war = 0;
  T.tagesfahrt(tag); const f = T.fahrt; for (let i = 0; i < 7100 && f.rest > 0.5; i++) { const b = T.buoy.position, P = T.P; let z = Math.atan2(b.x - P.x, b.z - P.z); if (sport !== 'sup') { const w = Math.atan2(T.W.x, T.W.z), a = wr(z - w); T.inp.ax = cl(-(cl(a / 1.95) * 1.95 - wr(P.yaw - w)) * 2.2); /* immer über Lee drehen, nicht höher als 112° */ } else T.inp.ax = cl(-wr(z - P.yaw) * 2.2); if (sport === 'sup') { T.inp.btn = true; T.inp.pb = P.en > 0.3; } if (sport === 'wing') T.inp.pb = P.foil < 0.5 && (P.dk || 0) < 0.4; T.advance(D); if (T.dead > 0 && !war) o.sturz++; war = T.dead > 0; }
  o.bojen = f.bojen; o.kmh = Math.round(f.tempo); T.inp.ax = 0; T.inp.btn = false;
  if (sport !== 'sup') for (const w of [540, 760, 1000]) { if (o.hoch >= ziel) break; T.tagesfahrt(tag); for (let i = 0; i < w; i++) { if (sport === 'wing') T.inp.pb = T.P.foil < 0.5 && (T.P.dk || 0) < 0.4; T.advance(D); } T.inp.pb = false; T.keys.Space = 1; for (let i = 0; i < T.gruen; i++) T.advance(D); T.keys.Space = 0; for (let i = 0; i < 1000 && (i < 100 || T.P.air); i++) T.advance(D); o.hoch = Math.max(o.hoch, T.fahrt.hoch); }
  return o; }"""


def tagesfahrt2(b, serve, errors, sportarten):
    page = oeffne(b, serve, errors, "Tagesfahrt"); orte = page.evaluate("""async S => { const m = await import('/js/tagesfahrt.js'), o = {}; for (let i = 0; i < 400; i++) { const t = m.tagVon(new Date(2026, 11, 26 + i)); if (S.includes(t.cfg.sport)) (o[t.cfg.sport + ' ' + t.cfg.spot] ||= { tag: t, ziel: m.ZIELE(t.cfg) }); } return Object.entries(o); }""", sportarten)
    for name, x in orte:
        z = x["ziel"]; r = page.evaluate(PILOT, [x["tag"], z["hoehe"]]); print(f"{name} {x['tag']['cfg']['wind']} kn: {r['bojen']} Bojen (Aufgabe {z['bojen']}), {r['kmh']} km/h ({z['tempo']}), {r['hoch']} m ({z['hoehe']}), {r['sturz']} Stürze", flush=True)
        if r["bojen"] < z["bojen"] or r["kmh"] < z["tempo"] or r["hoch"] < z["hoehe"]: errors.append(f"Tagesfahrt {name}: Aufgabe nicht zu schaffen {r}")
    page.context.close()
