'use strict';
// Экраны: заставка и выбор команды (перерисованы; логика выбора та же, что в main.js)
let titleT0 = 0;

function title() {
  const h = H, hz = Math.round(h * .46);
  // фон строится один раз на размер экрана и кэшируется на функции
  if (!title.bg || title.key !== W + 'x' + H) {
    const c = mk(W, h), g = c.getContext('2d');
    g.fillStyle = '#0b2233'; g.fillRect(0, 0, W, h);
    // трибуна: низкоконтрастные головы, редкие коралловые и кремовые точки
    const tones = ['#123247', '#173c53', '#0f2a3d'];
    for (let y = 0; y < hz; y += 7) for (let x = (y / 7 % 2) * 4 - 4; x < W; x += 8) {
      const n = Math.abs(Math.sin(x * 12.98 + y * 78.23) * 43758.5) % 1;
      const quiet = y < 100 && (PORT || x < OX + 215); g.fillStyle = quiet ? tones[Math.floor(n * 2.99)] : n > .96 ? '#ff4b3e' : n > .93 ? '#f4f1e2' : tones[Math.min(2, n / .93 * 3 | 0)];
      g.fillRect(x + 1, y + 2, 5, 4); g.fillRect(x, y + 6, 7, 2);
    }
    // прожекторы: ступенчатый луч, суммарная альфа около .06
    for (const lx of [.12, .88]) {
      const x = W * lx;
      for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(255,250,210,.012)'; g.beginPath(); g.arc(x, 12, 60 - k * 11, 0, 7); g.fill(); }
      g.fillStyle = '#fffbe0';
      for (let i = 0; i < 8; i++) g.fillRect(Math.round(x - 18 + (i % 4) * 10), 6 + (i >> 2) * 8, 7, 5);
    }
    // рекламные щиты 15px, текст по центру глифа (8px)
    for (let i = 0; i * 74 < W; i++) {
      const a = ADS[i % 5];
      g.fillStyle = a[1]; g.fillRect(i * 74, hz, 73, 15);
      const t = textImg(a[0], 8, a[2]);
      g.drawImage(t, Math.round(i * 74 + 36 - t.width / 2), hz + 4);
    }
    // перспективные полосы поля
    for (let y = hz + 15; y < h; y++) {
      const k = (y - hz) / (h - hz);
      for (let i = -9; i < 9; i++) {
        const a = W / 2 + i * 46 * (.6 + k * 1.3), b = W / 2 + (i + 1) * 46 * (.6 + k * 1.3);
        g.fillStyle = i & 1 ? '#3f8a3c' : '#357a35';
        g.fillRect(Math.floor(a), y, Math.ceil(b - a), 1);
      }
    }
    title.bg = c; title.key = W + 'x' + H;
  }
  X.drawImage(title.bg, 0, 0);

  // вход: только первые ~0.9 с; при reduced-motion все значения сразу финальные
  const el = now - titleT0;
  const at = (delay, dur) => FX.reduced ? 1 : clamp((el - delay) / dur, 0, 1);

  // игрок и мяч (анимация цикла как раньше), въезд справа
  if (!hero) hero = [0, 1, 2].map(f => raster(pose('kick', f), .5, ['#ff4b3e', 0, '#f4f1e2', '#ff4b3e'], { s: 1, h: 0, b: 0, l: 0 }, 92, 260));
  const hx = PORT ? W * .5 : OX + 232, hy = PORT ? h * .57 : 172;
  const ps = Math.round(30 * (1 - EASE.out(at(0, .35))));
  const ph = (now * .55) % 1, f = ph < .3 ? 0 : ph < .42 ? 1 : 2;
  X.save(); X.translate(ps, 0);
  X.fillStyle = 'rgba(0,20,0,.35)'; X.beginPath(); X.ellipse(hx + 6, hy + 36, 62, 11, 0, 0, 7); X.fill();
  X.drawImage(hero[f], Math.round(hx - 130), Math.round(hy - 172));
  const bt = Math.max(0, ph - .36), bx = hx + 58 + bt * 260, by = hy + 28 - bt * 190;
  if (ph < .36 || bt * 260 < W) drawBigBall(bx, by, 13 + bt * 16, ph < .36 ? 0 : bt * 9);
  X.restore();

  // заголовок: буквы падают по одной сверху
  const word = 'ГОЛАСО', tx = PORT ? Math.round(W / 2 - 96) : OX + 14, ty = PORT ? 34 : 26;
  for (let i = 0; i < word.length; i++) {
    const dy = Math.round(-14 * (1 - EASE.back(at(i * .045, .3))));
    T(word[i], tx + i * 32, ty + dy, { s: 32, sh: '#071a12' });
  }
  T('Пиксельный футбол', PORT ? W / 2 : tx + 1, ty + 38, { a: PORT ? 'c' : 'l', c: C.yel });

  // кнопки: въезжают слева, но клик работает сразу по финальному прямоугольнику
  const bw = PORT ? 200 : 144, bh = PORT ? 25 : 17, step = PORT ? 29 : 20;
  const bx0 = PORT ? Math.round(W / 2 - 100) : OX + 14, by0 = PORT ? h - 184 : 112;
  const eb = i => Math.round(-16 * (1 - EASE.out(at(i * .04, .22))));
  const BT = (i, s, y, o) => { X.save(); X.translate(eb(i), 0); const r = button(s, bx0, y, bw, bh, o); X.restore(); return r; };
  if (BT(0, 'ИГРАТЬ', by0, { p: 1 })) { mode = 'friendly'; goto('teams'); }
  if (BT(2, 'РЕЖИМЫ', by0 + step * 2)) goto('modes');
  if (BT(3, 'МОЯ КОМАНДА', by0 + step * 3)) goto('myteam');
  if (BT(1, 'С ДРУГОМ', by0 + step)) goto('net');
  if (BT(4, 'НАСТРОЙКИ', by0 + step * 4)) goto('settings');
  if (BT(5, 'УПРАВЛЕНИЕ', by0 + step * 5)) goto('help');
}

function teams() {
  const nm = mode === 'cup' ? 'ТВОЯ СБОРНАЯ' : sel ? 'СОПЕРНИК' : 'ТВОЯ СБОРНАЯ';
  if (backdrop(nm)) { if (sel) sel = 0; else goto(mode === 'net' ? 'net' : 'title'); return; }
  const cur = sel ? 'opp' : 'me', t = TEAMS[cfg[cur]], x = OX, y = OY;

  // панель выбранной команды 300×72
  const px = x + 10, py = y + 32;
  R(C.dark, px, py, 300, 72);
  X.drawImage(flagImg(t, 48, 32), px + 8, py + 8);
  if (!t.demo) t.demo = 1;
  X.drawImage(raster2(t), px + 78, py + 2);
  T(t.name.toUpperCase(), px + 8, py + 44);
  T('РЕЙТИНГ ' + t.ovr, px + 8, py + 56, { c: C.yel });

  // четыре подписанные полоски; значения плавно догоняют цель
  const tg = [t.at, t.te, t.df, t.sp];
  const dt = teams.lt === undefined ? 0 : clamp(now - teams.lt, 0, .1);
  teams.lt = now;
  if (!teams.v) teams.v = tg.slice();
  for (let i = 0; i < 4; i++) teams.v[i] = FX.reduced ? tg[i] : teams.v[i] + (tg[i] - teams.v[i]) * Math.min(1, dt * 14);
  let best = 0; for (let i = 1; i < 4; i++) if (tg[i] > tg[best]) best = i;
  const names = ['АТАКА', 'ТЕХНИКА', 'ЗАЩИТА', 'СКОРОСТЬ'];
  for (let i = 0; i < 4; i++) {
    const ry = py + 7 + i * 15, f = clamp((teams.v[i] - 60) / 35, 0, 1);
    T(names[i], px + 140, ry, { c: C.dim });
    R('#12402c', px + 208, ry + 4, 56, 5);
    R(i === best ? C.red : C.yel, px + 208, ry + 4, Math.round(56 * f), 5);
    T(String(Math.round(teams.v[i])), px + 292, ry, { a: 'r', c: C.ink });
  }

  // сетка флагов: ландшафт 34×28 (шаг строки 32), портрет 34×40 (шаг 46)
  const gy = y + 108, rs = PORT ? 46 : 32, ch = PORT ? 40 : 28, cw = 34;
  TEAMS.slice(0, 24).forEach((q, i) => {
    const bx = x + 10 + (i % 8) * 38, by = gy + Math.floor(i / 8) * rs, id = btns.length, r = reg(bx, by, cw, ch);
    if (focus === id && !touch && prevB.length && (just.moved)) cfg[cur] = i;
    const on = cfg[cur] === i, other = sel && cfg.me === i;
    R(on ? C.yel : other ? C.red : C.dark, bx, by, cw, ch);
    R(C.bg2, bx + 2, by + 2, cw - 4, ch - 4);
    X.drawImage(flagImg(q, 24, 14), bx + 5, by + (PORT ? 7 : 3));
    T(q.code, bx + 17, by + (PORT ? 24 : 16), { a: 'c', s: 10, c: on ? C.yel : C.ink });
    if (r) { cfg[cur] = i; focus = 25; }
  });

  // нижние кнопки: в портрете под сеткой (низ сетки + 10), высота 30
  const bY = PORT ? gy + 2 * rs + ch + 10 : y + 208, bH = PORT ? 30 : 22;
  if (button(mode === 'net' ? 'ВЫБРАТЬ' : mode === 'cup' ? 'НАЧАТЬ КУБОК' : sel || mode === 'cup' ? 'НА ПОЛЕ' : 'ДАЛЬШЕ', x + 180, bY, 130, bH, { p: 1 })) { if (mode === 'net') { save(); goto('net'); } else if (mode === 'cup') { newCup(); goto('cup'); } else if (!sel) { sel = 1; if (cfg.opp === cfg.me) cfg.opp = (cfg.me + 7) % 24; focus = 25; } else if (cfg.opp !== cfg.me) { save(); start(TEAMS[cfg.me], TEAMS[cfg.opp], { shoot: mode === 'pens' }); sel = 0; } }
  if (button('СЛУЧАЙНО', x + 10, bY, 100, bH)) { do cfg[cur] = Math.floor(rnd(24)); while (sel && cfg.opp === cfg.me); }
}
