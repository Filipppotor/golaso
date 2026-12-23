#!/usr/bin/env python3
"""Бот игры «Голасо»: приветственное окно, кнопки, выдача APK. Нужен только Python 3.8+.

  BOT_TOKEN=... SITE_URL=https://имя.github.io/golaso/ python3 bot.py --setup   один раз: описание, команды, кнопка меню
  BOT_TOKEN=... SITE_URL=https://имя.github.io/golaso/ python3 bot.py           отвечать на /start (работает, пока запущен)
"""
import json, os, re, sys, time, uuid, urllib.request, urllib.error
from pathlib import Path

HERE = Path(__file__).resolve().parent
TOKEN = os.environ.get("BOT_TOKEN", "").strip()
SITE = os.environ.get("SITE_URL", "").strip()
SITE = SITE.rstrip("/") + "/" if SITE else ""
APK = next((p for p in (HERE / "Golaso.apk", HERE.parent / "docs" / "Golaso.apk") if p.exists()), HERE / "Golaso.apk")
PIC = HERE / "welcome.png"
CACHE = HERE / "file_ids.json"

ABOUT = ("ГОЛАСО: футбол из кнопочного телефона\n\n"
         "• 24 сборные, есть Узбекистан\n"
         "• лига, кубок, 12 миссий и штрафные\n"
         "• матч с другом по коду\n"
         "• играй в браузере или поставь на Android\n\n"
         "Нажми «Старт» 👇")
SHORT = "Пиксельный футбол: 24 сборные, кубок, пенальти и матч с другом. Android и браузер."
HELLO = ("<b>Привет, {name}! Это ГОЛАСО</b>\n\n"
         "Футбол, как на кнопочном телефоне: 24 сборные, лига, кубок, миссии и своя команда.\n\n"
         "<b>Играть сейчас</b>: прямо здесь, ничего не ставить.\n"
         "<b>Скачать APK</b>: игра на Android, работает без интернета.\n"
         "<b>С другом</b>: создай матч и отправь код из пяти цифр.")
HELP = ("<b>Как играть</b>\n\n"
        "<b>Стик</b>: бег, до упора ускорение\n"
        "<b>ПАС</b>: отдать мяч, без мяча сменить игрока\n"
        "<b>УДАР</b>: держи, чтобы набрать силу, без мяча подкат\n"
        "<b>НАВЕС</b>: держи, чтобы бить дальше\n"
        "<b>ХОД</b>: пас на рывок вперёд\n"
        "<b>ОТБОР</b>: держи без мяча, игрок сам идёт в отбор\n\n"
        "Шкала удара до 70% идёт в створ, дальше мяч летит выше.")
APKTXT = "Открой файл и разреши установку из Telegram. Android 5.0 и новее."

def call(method, fields=None, file=None, timeout=70):
    b = uuid.uuid4().hex; body = b""
    for k, v in (fields or {}).items():
        v = v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)
        body += f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
    if file:
        key, path = file
        body += f'--{b}\r\nContent-Disposition: form-data; name="{key}"; filename="{path.name}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode() + path.read_bytes() + b"\r\n"
    body += f"--{b}--\r\n".encode()
    r = urllib.request.Request(f"https://api.telegram.org/bot{TOKEN}/{method}", body, {"Content-Type": f"multipart/form-data; boundary={b}"})
    try:
        with urllib.request.urlopen(r, timeout=timeout) as f: return json.load(f)
    except urllib.error.HTTPError as e:
        return json.loads(e.read() or b"{}")

def ids(): return json.loads(CACHE.read_text()) if CACHE.exists() else {}

def send_file(method, key, path, fields):
    """Второй раз файл уже не загружается: Telegram отдаёт его по file_id."""
    tag = f"{path.name}:{path.stat().st_size}"; have = ids()
    if tag in have and call(method, {**fields, key: have[tag]}).get("ok"): return True
    r = call(method, fields, (key, path))
    if not r.get("ok"): print(method, r.get("description"), flush=True); return False
    f = r["result"][key]; have[tag] = (f[-1] if isinstance(f, list) else f)["file_id"]; CACHE.write_text(json.dumps(have)); return True

def keyboard(code=""):
    rows = []
    if SITE:
        play = SITE + "play/"
        rows.append([{"text": "Войти в матч " + code if code else "Играть сейчас", "web_app": {"url": play + ("#" + code if code else "")}}])
        rows.append([{"text": "Скачать APK", "callback_data": "apk"}, {"text": "С другом", "web_app": {"url": play + "#online"}}])
        rows.append([{"text": "Как играть", "callback_data": "help"}, {"text": "Сайт игры", "url": SITE}])
    else:
        rows.append([{"text": "Скачать APK", "callback_data": "apk"}, {"text": "Как играть", "callback_data": "help"}])
    return {"inline_keyboard": rows}

def esc(s): return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

def hello(chat, name, code=""):
    f = {"chat_id": str(chat), "caption": HELLO.format(name=esc(name[:40] or "друг")), "parse_mode": "HTML", "reply_markup": keyboard(code)}
    if not (PIC.exists() and send_file("sendPhoto", "photo", PIC, f)):
        call("sendMessage", {"chat_id": str(chat), "text": f["caption"], "parse_mode": "HTML", "reply_markup": f["reply_markup"]})

def apk(chat): send_file("sendDocument", "document", APK, {"chat_id": str(chat), "caption": APKTXT})
def helpme(chat): call("sendMessage", {"chat_id": str(chat), "text": HELP, "parse_mode": "HTML"})

def on(u):
    q = u.get("callback_query")
    if q:
        call("answerCallbackQuery", {"callback_query_id": q["id"]}); m = q.get("message")
        if m: (apk if q.get("data") == "apk" else helpme)(m["chat"]["id"])
        return
    m = u.get("message")
    if not m or m["chat"]["type"] != "private": return
    t = m.get("text", ""); chat = m["chat"]["id"]
    if t.startswith("/apk"): return apk(chat)
    if t.startswith("/help"): return helpme(chat)
    code = re.search(r"\b\d{5}\b", t)   # прислали код матча или открыли t.me/бот?start=12345
    hello(chat, m.get("from", {}).get("first_name", ""), code.group() if code else "")

def setup():
    ok = True
    todo = [("setMyDescription", {"description": ABOUT}), ("setMyShortDescription", {"short_description": SHORT}),
            ("setMyCommands", {"commands": [{"command": "start", "description": "Начать"}, {"command": "apk", "description": "Скачать игру"}, {"command": "help", "description": "Как играть"}]})]
    if SITE: todo.append(("setChatMenuButton", {"menu_button": {"type": "web_app", "text": "Играть", "web_app": {"url": SITE + "play/"}}}))
    for m, f in todo:
        r = call(m, f); ok &= bool(r.get("ok")); print("ok " if r.get("ok") else "нет", m, r.get("description", ""), flush=True)
    return ok

def main():
    if not TOKEN: sys.exit("Нет BOT_TOKEN")
    me = call("getMe")
    if not me.get("ok"): sys.exit("Telegram не принял токен: " + str(me.get("description")))
    ok = setup()
    if "--setup" in sys.argv: sys.exit(0 if ok else 1)
    call("deleteWebhook"); print("Бот запущен: @" + me["result"]["username"], flush=True); off = 0
    while True:
        try:
            r = call("getUpdates", {"timeout": "50", "offset": str(off), "allowed_updates": ["message", "callback_query"]})
            if not r.get("ok"): print(r.get("description"), flush=True); time.sleep(5)
            for u in r.get("result", []):
                off = u["update_id"] + 1
                try: on(u)
                except Exception as e: print("ошибка:", type(e).__name__, flush=True)
        except Exception as e:
            print("сеть:", type(e).__name__, flush=True); time.sleep(5)

if __name__ == "__main__": main()
