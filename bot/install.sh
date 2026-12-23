#!/bin/bash
# Бот как служба на Ubuntu, запуск от root: bash bot/install.sh
set -e
cd "$(dirname "$0")"; D=/opt/golaso-bot; mkdir -p $D; cp bot.py welcome.png ../docs/Golaso.apk $D/
read -rsp "Вставь токен бота (не будет виден) и нажми Enter: " T; echo
read -rp "Адрес сайта (https://имя.github.io/golaso/): " U
( umask 077; printf 'BOT_TOKEN=%s\nSITE_URL=%s\n' "$T" "$U" > $D/env )
cat > /etc/systemd/system/golaso-bot.service <<S
[Unit]
After=network-online.target
[Service]
EnvironmentFile=$D/env
ExecStart=/usr/bin/python3 $D/bot.py
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
S
systemctl daemon-reload; systemctl enable golaso-bot >/dev/null; systemctl restart golaso-bot; sleep 4; journalctl -u golaso-bot -n 6 --no-pager
