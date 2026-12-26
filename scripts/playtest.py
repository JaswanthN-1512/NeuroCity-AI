"""Acceptance runner against a disposable local server. Use CITY_DB for an isolated test database."""

from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import os, shutil

ROOT = Path(__file__).resolve().parents[1]
url = os.getenv("TEST_URL", "http://127.0.0.1:8765")


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=shutil.which("chromium") or None,
            args=[
                "--enable-unsafe-swiftshader",
                "--disable-gpu-compositing",
                "--disable-dev-shm-usage",
            ],
        )
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        errors = []
        page.add_init_script(
            "localStorage.setItem('neuro-prefs', JSON.stringify({height:540, auto:true}))"
        )
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on(
            "console",
            lambda msg: print(msg.type, msg.text[:200], flush=True)
            if msg.type in ("error", "warning")
            else None,
        )
        page.set_default_timeout(65000)

        def cmd(action, value=None, key=""):
            r = page.request.post(
                url + "/api/command", data=dict(action=action, value=value, key=key)
            )
            assert r.ok, r.text()

        def shot(name):
            page.screenshot(path=str(ROOT / "screenshots" / f"{name}.png"))
            print(name, page.locator("body").inner_text()[-365:], flush=True)

        def click(label):
            page.get_by_role("button", name=label, exact=True).first.dispatch_event(
                "click"
            )

        def key(k):
            page.keyboard.press(k)

        def close():
            key("Escape")
            page.wait_for_selector(".drawer", state="hidden")

        cmd("new", {"mode": "Emergency"})
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_selector(".primary")
        page.wait_for_timeout(3400)
        shot("golden-hour")
        key("t")
        page.wait_for_selector(".drawer")
        page.get_by_label("Signal policy").select_option("Adaptive")
        click("Hold N–S")
        shot("traffic")
        click("Auto")
        close()
        key("v")
        page.get_by_label("City command").fill("Set the time to 6 PM")
        key("Enter")
        page.get_by_text("Clock set to 18:00.").wait_for()
        close()
        key("Escape")
        click("Saves")
        page.get_by_role("button", name="Save", exact=True).or_(
            page.get_by_role("button", name="Overwrite", exact=True)
        ).first.dispatch_event("click")
        page.get_by_text("Saved to Slot 1", exact=True).first.wait_for()
        close()
        cmd("weather", "Clear")
        cmd("load", None, "Slot 1")
        cmd("restart")
        key("3")
        key("e")
        page.wait_for_selector(".result")
        assert "Mission complete" in page.locator(".result").inner_text()
        shot("success")
        click("Restart mission")
        page.wait_for_selector(".result", state="hidden")
        cmd("signal", "EW", "D2")
        cmd("speed", 4)
        key("e")
        page.wait_for_selector(".result", timeout=95000)
        assert "Time expired" in page.locator(".result").inner_text()
        shot("timeout")
        click("Restart mission")
        page.wait_for_selector(".result", state="hidden")
        key("Escape")
        click("Sandbox")
        page.get_by_text("Build road", exact=True).wait_for()
        cmd("pause", True)
        click("Build road")
        page.get_by_text("Development belt · 1 additions", exact=False).wait_for()
        expect(page.get_by_role("button", name="Undo")).to_be_enabled(timeout=40000)
        click("Undo")
        page.get_by_text("Development belt · 0 additions").wait_for()
        close()
        key("Escape")
        cmd("pause", False)
        click("Settings")
        click("Performance")
        page.wait_for_timeout(4100)
        shot("performance")
        close()
        page.set_viewport_size({"width": 820, "height": 600})
        key("m")
        page.wait_for_selector(".bigmap")
        close()
        key("c")
        key("r")
        cmd("new", {"mode": "Emergency"})
        assert not errors, errors
        print("PASS", flush=True)
        browser.close()


if __name__ == "__main__":
    run()
