"""Alles rund um die Fahrt: Pause, Ton, Tagesfahrt und Spielen ohne Netz. Gestartet von tests/play.py mit --teil pause, tagesfahrt, tagesfahrt2 oder offline."""


def oeffne(b, serve, errors, name, hash="#test", vorher=None, w=390, h=664, **k):
    """Eigenes Fenster mit eigenem Speicher, wie ein Handy im Hochformat."""
    k = {"has_touch": True, "is_mobile": True, **k}
    ctx = b.new_context(viewport={"width": w, "height": h}, **k); page = ctx.new_page(); page.set_default_timeout(60_000)
    page.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    page.route("**/*", serve)
    if vorher: page.add_init_script(vorher)
    page.goto("http://game.test/" + hash); page.wait_for_function("window.T", timeout=120_000)
    page.evaluate("T.R.render = () => {}, document.getElementById('load')?.remove()")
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
