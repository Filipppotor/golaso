// fx.js — частицы, тряска, отдача сетки и шторка перехода.
// Мир в метрах: x вправо, y к зрителю, z вверх. Без 'use strict' — иначе самопроверка из спеки не видит FX/EASE.

// Функции плавности: t зажимается в 0..1
const EASE = {
  out(t) { t = Math.min(1, Math.max(0, t)); return 1 - Math.pow(1 - t, 4); },
  inOut(t) { t = Math.min(1, Math.max(0, t)); return t < .5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2; },
  // ease-out-back, c1 = 1.2 (back(0)=0, back(1)=1)
  back(t) { t = Math.min(1, Math.max(0, t)); const c1 = 1.2, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
};

const FX = {
  // уважаем prefers-reduced-motion; если matchMedia нет — false
  reduced: (typeof matchMedia === 'function') ? !!matchMedia('(prefers-reduced-motion: reduce)').matches : false,

  p: [],                       // частицы
  shakeT: 0, shakeD: 0, shakeA: 0,
  netT: 0,                     // таймер отдачи сетки
  pop: 0,                      // таймер подсветки счёта
  wipe: null,                  // шторка перехода {t, d}

  // добавить частицу; лимит 220, при переполнении удаляем самую старую
  _add(o) {
    if (FX.p.length >= 220) FX.p.shift();
    FX.p.push(o);
  },

  // шаг симуляции: гравитация, отскок от земли, время жизни, таймеры
  step(dt) {
    const p = FX.p;
    let w = 0;
    for (let i = 0; i < p.length; i++) {
      const q = p[i];
      q.vz -= 9.8 * q.g * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.z < 0) { q.z = 0; q.vx *= .5; q.vy *= .5; q.vz = 0; }
      q.life -= dt;
      if (q.life > 0) p[w++] = q; // убираем мёртвые на месте
    }
    p.length = w;
    FX.shakeT = Math.max(0, FX.shakeT - dt);
    FX.netT = Math.max(0, FX.netT - dt);
    FX.pop = Math.max(0, FX.pop - dt);
  },

  // пыль из-под ног
  dust(x, y, n = 8, color = '#c9b27a') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = Math.random() * 1.6;
      const life = .25 + Math.random() * .3;
      FX._add({ x, y, z: .05, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: .4 + Math.random() * 1.4,
        g: .5, life, max: life, size: Math.random() < .5 ? 1 : 2, color, fade: false });
    }
  },

  // дёрн из-под подката: летит примерно по ang ±0.5 рад
  turf(x, y, ang) {
    for (let i = 0; i < 5; i++) {
      const a = ang + (Math.random() - .5), s = 1 + Math.random() * 2;
      const life = .3 + Math.random() * .3;
      FX._add({ x, y, z: .05, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 1 + Math.random() * 1.4,
        g: 1, life, max: life, size: 1 + Math.floor(Math.random() * 2),
        color: Math.random() < .5 ? '#5f7a26' : '#8e7638', fade: false });
    }
  },

  // след: неподвижная точка, гаснет
  trail(x, y, z) {
    const life = .22;
    FX._add({ x, y, z, vx: 0, vy: 0, vz: 0, g: 0, life, max: life, size: 2, color: '#ffffff', fade: true });
  },

  // капли дождя при касании воды
  splash(x, y) {
    for (let i = 0; i < 3; i++) {
      const life = .15 + Math.random() * .15;
      FX._add({ x, y, z: .05, vx: 0, vy: 0, vz: .8 + Math.random() * .8, g: 1, life, max: life,
        size: 1, color: '#cfe0ea', fade: false });
    }
  },

  // рисование: project(x,y,z) -> [sx,sy] целые
  draw(ctx, project) {
    for (const q of FX.p) {
      const r = q.max > 0 ? q.life / q.max : 0;
      if (q.fade) {
        ctx.globalAlpha = r * .5;
      } else {
        if (r < .15) continue;
        ctx.globalAlpha = 1;
      }
      const [sx, sy] = project(q.x, q.y, q.z);
      ctx.fillStyle = q.color;
      ctx.fillRect(sx, sy, q.size, q.size);
    }
    ctx.globalAlpha = 1;
  },

  // тряска экрана
  shake(t = .25, amp = 3) {
    if (FX.reduced) return;
    FX.shakeT = t; FX.shakeD = t; FX.shakeA = amp;
  },

  // смещение тряски в целых пикселях
  offset(now) {
    if (FX.shakeT <= 0 || FX.shakeD <= 0) return [0, 0];
    const a = FX.shakeA * (FX.shakeT / FX.shakeD);
    return [Math.round(a * Math.sin(now * 71)), Math.round(a * Math.cos(now * 83))];
  },

  // сетка получила удар
  netHit() { FX.netT = .7; },

  // выгиб сетки в метрах для точки k (0..1) на нити
  netWave(k, now) {
    if (FX.reduced || FX.netT <= 0) return 0;
    return .9 * (FX.netT / .7) * Math.sin(Math.PI * k) * Math.abs(Math.cos(now * 16));
  },

  // подсветка счёта
  scorePop() { FX.pop = .45; },

  // сброс всего состояния
  clear() {
    FX.p.length = 0;
    FX.shakeT = 0; FX.shakeD = 0; FX.shakeA = 0;
    FX.netT = 0; FX.pop = 0; FX.wipe = null;
  },

  // старт шторки перехода
  startWipe() { FX.wipe = { t: 0, d: FX.reduced ? .12 : .42 }; },

  // шторка: 8 полос, каждая уезжает вниз; при reduced — одна плашка с затуханием
  drawWipe(ctx, W, H, dt, c1, c2) {
    const w = FX.wipe;
    if (!w) return;
    w.t += dt;
    const k = EASE.out(w.d > 0 ? w.t / w.d : 1);
    if (FX.reduced) {
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = c1;
      ctx.fillRect(0, 0, W, H);
    } else {
      const bw = Math.ceil(W / 8) + 1;
      const den = Math.max(w.d - .16, .001); // защита от деления на ноль
      for (let i = 0; i < 8; i++) {
        const u = Math.min(1, Math.max(0, (w.t - i * .02) / den));
        const y = H * EASE.out(u);
        ctx.fillStyle = i % 2 ? c2 : c1;
        ctx.fillRect(i * bw, y, bw, H);
      }
    }
    ctx.globalAlpha = 1;
    if (w.t >= w.d) FX.wipe = null;
  }
};
