"""End-to-end tests against a local static server or the Pages deployment."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
import sys, json, shutil

base = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000/").rstrip("/") + "/"
portable = "--portable" in sys.argv
if portable:
    base = Path("Genesis.html").resolve().as_uri()
origin = urlsplit(base).netloc
errors = []
external = []

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    page = context.new_page()
    page.set_default_timeout(12000)
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    context.on("request", lambda r: external.append(r.url) if urlsplit(r.url).netloc not in (origin, "") else None)
    if portable: context.set_offline(True)
    page.goto(base)
    page.wait_for_selector(".flag")
    def click(key):
        page.locator('[data-id="'+key+'"]:visible').first.click()
    def pause():
        click("toggle")
        expect(page.locator('[data-id=toggle]')).to_have_attribute('aria-label','Retomar')
    def ready():
        page.wait_for_selector(".flag")
        page.wait_for_selector("#loading",state="hidden")
    def label():
        return page.locator(".date").inner_text()
    pause()
    initial = label()
    assert page.locator(".flag").count() == 6
    if not portable:
        page.evaluate('navigator.serviceWorker.ready.then(()=>true)')
        page.evaluate('navigator.serviceWorker.controller ? true : new Promise(r=>navigator.serviceWorker.oncontrollerchange=()=>r(true))')
        for file in (Path(__file__).resolve().parents[1]/"public").iterdir():
            r=context.request.get(base+file.name)
            assert r.ok and r.body()==file.read_bytes(), (file.name,r.status)
        print("All public files identical at",base)
    for width,height in [(1440,900),(1280,720),(1024,768),(768,1024),(390,844),(320,568),(844,390)]:
        page.set_viewport_size({"width":width,"height":height})
        page.wait_for_timeout(120)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        for key in ("mode","layers","toggle","more","civs","timeline","charts","new"):
            btn=page.locator('[data-id="'+key+'"]:visible').first
            assert btn.evaluate("""el=>{const b=el.getBoundingClientRect(); return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}"""), (width,key)
        click("charts")
        expect(page.locator("article")).to_have_count(3)
        click("close")
    print("Seven responsive layouts and charts OK")
    page.set_viewport_size({"width":1440,"height":900})
    page.wait_for_timeout(150)
    click("save")
    for key in ("population","resources","fertility","terrain","borders"):
        click("layers")
        click("layer-"+key)
    click("more")
    click("less")
    click("reset")
    def capital():
        box=page.locator(".flag").first.bounding_box()
        page.mouse.click(box["x"]+box["width"]/2,box["y"]+box["height"]/2)
    capital()
    expect(page.locator("dialog")).to_contain_text("Nascimentos")
    page.locator("dialog .list").first.click()
    expect(page.locator("dialog")).to_contain_text("Cultura")
    page.locator("dialog .wide").click()
    click("reset")
    click("mode")
    click("mode-creator")
    click("action-rain")
    capital()
    expect(page.locator("#toast")).to_have_text("Intervenção aplicada")
    click("mode")
    click("mode-observer")
    click("timeline")
    page.locator("#search").fill("Chuvas")
    expect(page.locator("#results")).to_contain_text("Chuvas")
    click("close")
    click("worlds")
    with page.expect_download() as download:
        click("export")
    raw=download.value.path().read_bytes()
    saved=json.loads(raw)
    assert saved["effects"][0]["type"]=="rain"
    click("close")
    click("speed-50")
    expect(page.locator('.date')).not_to_have_text(initial)
    pause()
    assert label()!=initial
    click("worlds")
    click("load-0")
    ready()
    assert label()==initial
    click("worlds")
    page.locator("#file").set_input_files({"name":"world.json","mimeType":"application/json","buffer":raw})
    ready()
    assert label()==initial
    click("worlds")
    with page.expect_download() as restored:
        click("export")
    assert json.loads(restored.value.path().read_bytes())==saved
    click("repeat")
    ready()
    pause()
    assert "0" in label()
    click("new")
    page.locator("[name=name]").fill("Teste")
    page.locator("[name=seed]").fill("Azul")
    page.locator("[name=count]").fill("3")
    page.locator("button[type=submit]").click()
    ready()
    pause()
    expect(page.locator(".flag")).to_have_count(3)
    click("settings")
    click("lang-1")
    expect(page.locator("dialog")).to_contain_text("Settings")
    click("close")
    context.set_offline(True)
    page.reload()
    ready()
    expect(page.locator(".world")).to_contain_text("Teste")
    click("toggle")
    expect(page.locator('.date')).not_to_have_text('Year 0')
    context.set_offline(False)
    print("Creation, controls, layers, inspections, creator, timeline, saves, file round trip, language and offline OK")
    mobile=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    phone=mobile.new_page()
    phone.on("pageerror",lambda exc:errors.append(str(exc)))
    if portable: mobile.set_offline(True)
    phone.goto(base)
    phone.wait_for_selector(".flag")
    phone.tap('[data-id=toggle]')
    phone.tap('[data-id=more]')
    phone.tap('[data-id=civs]')
    phone.tap('dialog .list:first-child')
    expect(phone.locator("dialog")).to_contain_text("Capital")
    phone.tap('[data-id=close]')
    phone.tap('[data-id=menu]')
    phone.tap('dialog [data-id=settings]')
    phone.tap('[data-id=lang-1]')
    expect(phone.locator("dialog")).to_contain_text("English")
    browser.close()
    assert not errors,errors
    assert not external,external
    print("Touch OK, no console errors or external requests")
