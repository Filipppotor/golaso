# Голасо

Пиксельный футбол в духе старых Java-игр: 24 сборные, лига, кубок, миссии, штрафные, своя команда и матч с другом по коду. Имена игроков вымышлены.

- `docs/`: сайт для GitHub Pages, веб-игра (`docs/play/`) и `Golaso.apk`
- `src/`: код игры, `models/`: 3D-модели Sculta и их рендер в спрайты
- `bot/`: Telegram-бот, `android/`: оболочка APK

## Сайт
https://filipppotor.github.io/golaso/

Settings → Pages → Source: GitHub Actions. Чтобы обновить игру, загрузи в корень `golaso.zip`: workflow «Сайт» распакует его и выложит.

## Бот
1. Settings → Secrets and variables → Actions → `BOT_TOKEN`.
2. Actions → «Приветственное окно бота» → Run workflow: описание, команды и кнопка «Играть».
3. Картинка окна: BotFather → Edit Bot → Edit Description Picture → `bot/welcome_640x360.png`.
4. Ответы на `/start` работают, пока запущен `bot/bot.py` (на Ubuntu: `bash bot/install.sh`).

## Сборка
`npm i && python3 build.py` собирает `dist/index.html`, `build_apk.sh` собирает APK. Ключ подписи в репозиторий не кладётся.

Библиотеки: PeerJS (MIT), шрифт Press Start 2P (OFL).
