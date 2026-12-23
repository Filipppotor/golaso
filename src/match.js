'use strict';
// ---------- симуляция матча (метры, секунды; +x вправо, +y к зрителю) ----------
const DT = 1 / 60, G = 9.8;
const DIFF = [{ dec: .7, err: 1.7, steal: .75, spd: .92, gk: .94 }, { dec: .45, err: 1.2, steal: 1.05, spd: .98, gk: 1.01 }, { dec: .32, err: .95, steal: 1.35, spd: 1.02, gk: 1.05 }, { dec: .22, err: .8, steal: 1.7, spd: 1.05, gk: 1.09 }];
const FORM = [ // роль, x, y  (для атаки вправо)
  ['GK', -1, 0], ['D', -.62, -.72], ['D', -.7, -.25], ['D', -.7, .25], ['D', -.62, .72],
  ['M', -.08, -.78], ['M', -.2, -.24], ['M', -.12, .26], ['M', -.08, .78], ['F', .5, -.24], ['F', .55, .26]];
let M = null;
const hyp = Math.hypot, angD = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const colDist = (a, b) => { a = hex(a); b = hex(b); return hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };

function newMatch(o) { // o: {a,b,human:[bool,bool],diff,len,weather,knockout,shoot}
  sprites = new Map(); FX.clear();
  const kitA = o.a.kit.slice(); let kitB = o.b.kit.slice();
  if (colDist(kitA[0], kitB[0]) < 130) { const alt = [['#f4f6f8', 0, '#f4f6f8', '#f4f6f8'], ['#20305c', 0, '#20305c', '#20305c'], ['#f0d030', 0, '#20242c', '#f0d030']]; kitB = alt.sort((x, y) => Math.min(colDist(y[0], kitA[0]), 260) - Math.min(colDist(x[0], kitA[0]), 260))[0].slice(); }
  M = { o, t: 0, clock: 0, half: 1, inj: 0, state: 'intro', st: 0, score: [0, 0], goals: [], teams: [], b: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rot: 0 }, owner: null, lastT: 0, lastP: null, poss: 0, kickT: 9, recv: null, off: new Set(), stats: { shots: [0, 0], on: [0, 0], fouls: [0, 0], corners: [0, 0], poss: [1, 1] }, rec: [], dead: null, banner: null, cam: { x: 0, y: -24 }, D: DIFF[o.diff], excite: 0, conf: [] };
  [o.a, o.b].forEach((info, ti) => {
    const kit = Object.assign(ti ? kitB : kitA, { id: 'k' + ti }), gk = Object.assign([ti ? '#8a5cc8' : '#e88a28', 0, '#20242c', ti ? '#8a5cc8' : '#e88a28', '#f4f6f8'], { id: 'g' + ti });
    const dark = { UZB: 0, ARG: 0, URU: 0, CRO: 0, ITA: 0, NGA: 3, MAR: 1, BRA: 1, COL: 1, JPN: 0, SWE: 0, DEN: 0, POL: 0, TUR: 1, MEX: 1 }[info.code];
    const T = { i: ti, info, kit, gk, dir: ti ? -1 : 1, human: o.human[ti], ctrl: null, P: [] };
    FORM.forEach((f, i) => { const s = dark === undefined ? pick2([0, 0, 1, 0, 2, 3], ((i * 37 + info.ovr * 13) % 97) / 97) : clamp(dark + ((i * 5) % 3 === 0 ? 1 : 0) - (dark === 3 ? 0 : 0), 0, 3), light = ['SWE', 'DEN', 'GER', 'NED', 'POL'].includes(info.code);
      const lk = { s, h: s > 1 ? 3 : light ? [2, 1, 2, 0][i % 4] : [0, 3, 1, 0, 0][i % 5], b: i === 3 ? 1 : 0, l: i === 7 || i === 9 ? 1 : 0 }; lk.id = 'l' + lk.s + lk.h + lk.b + lk.l;
      const v = ((i * 31 + info.at) % 9) - 4; T.P.push({ t: ti, i, role: f[0], hx: f[1], hy: f[2], name: info.pl[i], look: lk, x: 0, y: 0, vx: 0, vy: 0, face: ti ? Math.PI : 0, ph: i, dx: 0, dy: 0, spr: 0, cool: 0, stun: 0, act: null, dec: rnd(.5), yc: 0, out: false, sta: 1,
        sp: (info.sp + v) / 100, te: (info.te - v + (f[0] === 'F' ? 3 : 0)) / 100, sh: (info.at + (f[0] === 'F' ? 6 : f[0] === 'D' ? -12 : -2)) / 100, df: (info.df + (f[0] === 'D' ? 5 : f[0] === 'F' ? -14 : -2)) / 100 }); });
    M.teams.push(T);
  });
  M.teams.forEach((T, i) => setForm(T, (o.forms && o.forms[i]) || (T.human ? cfg.form : FKEYS[(T.info.at + T.info.df) % FKEYS.length]) || '4-4-2')); M.teams.forEach(T => { T.tac = T.human ? cfg.tac - 1 : 0; });
  buildField(o.weather, kitA[0], kitB[0]);
  if (o.shoot) { M.half = 5; startShootout(); } else { lineup(); }
}
const all = () => M.teams[0].P.concat(M.teams[1].P).filter(p => !p.out);
const act = (p, n, d) => { p.act = { n, t: 0, d }; };
const homeOf = p => { const d = M.teams[p.t].dir; return [p.hx * d * 50, p.hy * d * 30]; };
function lineup() { M.teams.forEach((T, ti) => T.P.forEach((p, i) => { p.x = (ti ? 1 : -1) * (3 + i * 1.35); p.y = -26; p.face = Math.PI / 2; p.vx = p.vy = 0; })); M.cam.x = 0; M.cam.y = -58; M.b.x = 0; M.b.y = -25; }
function setState(s) { M.state = s; M.st = 0; }
function banner(t, d = 1.6) { M.banner = { t, d, a: 0 }; }

function kickoff(ti) { if (M.noFoe) ti = 0;
  M.owner = null; M.recv = null; M.off.clear(); Object.assign(M.b, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
  for (const T of M.teams) for (const p of T.P) { if (p.out) continue; const d = T.dir; p.x = p.role === 'GK' ? -d * 51 : -d * (14 + (p.hx < 0 ? -p.hx * 34 : (1 - p.hx) * 4)); if (p.role === 'F') p.x = -d * 11; if (p.role === 'M') p.x = -d * 19; p.y = p.hy * d * 28; p.vx = p.vy = 0; p.act = null; p.stun = 0; p.face = d > 0 ? 0 : Math.PI; p.cool = 0; }
  const T = M.teams[ti], F = T.P.filter(p => p.role !== 'GK' && !p.out).slice(-2); const a = F[1], b = F[0]; a.x = -T.dir * .5; a.y = -.2; a.face = T.dir > 0 ? 0 : Math.PI; b.x = -T.dir * 2.2; b.y = 3.4; b.face = -Math.PI / 2;
  M.owner = a; M.poss = M.lastT = ti; M.dead = { type: 'kick', team: ti, taker: a, x: 0, y: 0 }; setState('set'); banner('НАЧАЛО', 1.3); snd('whistle'); M.cam.x = 0; M.cam.y = 0; if (T.human) T.ctrl = a; autoCtrl();
}
// ---------- стандарты ----------
const DEADN = { throw: 'АУТ', corner: 'УГЛОВОЙ', goal: 'УДАР ОТ ВОРОТ', free: 'ШТРАФНОЙ', pen: 'ПЕНАЛЬТИ', offside: 'ОФСАЙД' };
function callDead(type, team, x, y) { if (M.state !== 'play') return; if (M.noFoe && type !== 'goal') team = 0; M.next = { type, team, x, y }; setState('out'); if (type === 'corner') M.stats.corners[team]++; if (type !== 'throw' && type !== 'goal' && type !== 'corner') snd('whistle'); }
function setupDead() {
  const { type, team, x, y } = M.next, A = M.teams[team], B = M.teams[1 - team], d = A.dir, b = M.b; M.owner = null; M.recv = null; M.off.clear();
  Object.assign(b, { x, y, z: 0, vx: 0, vy: 0, vz: 0 });
  for (const T of M.teams) for (const p of T.P) { if (p.out) continue; const [hx, hy] = target(p, T.i === team); p.x = clamp(hx, -51, 51); p.y = clamp(hy, -33, 33); p.vx = p.vy = 0; p.act = null; p.stun = 0; p.cool = 0; p.face = Math.atan2(y - p.y, x - p.x); }
  const fld = T => T.P.filter(p => !p.out && p.role !== 'GK'), near = (T, px, py) => fld(T).sort((p, q) => hyp(p.x - px, p.y - py) - hyp(q.x - px, q.y - py)); let tk;
  if (type === 'goal') { tk = A.P[0]; tk.x = x - d * 1; tk.y = y; }
  else if (type === 'corner' || type === 'pen') { tk = type === 'pen' ? fld(A).slice(-1)[0] : fld(A).filter(p => p.role === 'M')[y < 0 ? 0 : 1] || fld(A)[0]; }
  else tk = near(A, x, y)[0];
  if (type === 'corner') { const spots = [[5, -3], [8, 2], [11, -1], [7, 6], [13, 5], [9, -6]], at = fld(A).filter(p => p !== tk).slice(-6); at.forEach((p, i) => { p.x = d * (HL - spots[i][0]) + rnd(-1, 1); p.y = spots[i][1] + rnd(-1, 1); }); const df = fld(B); at.forEach((p, i) => { if (df[i]) { df[i].x = p.x + d * 1.4; df[i].y = p.y + rnd(-.8, .8); } }); tk.x = x + d * .5; tk.y = y + Math.sign(y) * .4; }
  else if (type === 'pen') { b.x = d * 41.5; b.y = 0; for (const p of all()) if (p !== tk && p.role !== 'GK') { p.x = d * rnd(27, 34); p.y = (p.i - 5.5) * 3 + rnd(-1, 1); } tk.x = b.x - d * 2; tk.y = -.6; }
  else if (type === 'throw') { tk.x = x; tk.y = y + Math.sign(y) * .4; b.z = 2; }
  else if (type !== 'goal') { tk.x = x - d * 1; tk.y = y + .3; const gd = hyp(d * HL - x, y); if (gd < 34 && !M.next.nowall) { const an = Math.atan2(-y, d * HL - x), w = near(B, x, y).slice(0, gd < 27 ? 4 : 2); w.forEach((p, i) => { p.x = x + Math.cos(an) * 9.2 - Math.sin(an) * (i - w.length / 2 + .5) * .8; p.y = y + Math.sin(an) * 9.2 + Math.cos(an) * (i - w.length / 2 + .5) * .8; p.wall = 1; }); } }
  for (const p of fld(B)) { const q = hyp(p.x - b.x, p.y - b.y), R = type === 'throw' ? 3 : 9.15; if (q < R && !p.wall) { p.x = b.x + (p.x - b.x) / (q || 1) * R - d * -.1; p.y = clamp(b.y + (p.y - b.y) / (q || 1) * R, -33, 33); if (Math.abs(p.x) > 52) p.x = Math.sign(p.x) * 45; } p.wall = 0; }
  const gk = B.P[0]; gk.x = d * (HL - .5); gk.y = type === 'corner' ? 0 : clamp(b.y * .12, -2, 2); if (type === 'pen') { gk.y = 0; gk.x = d * (HL - .1); }
  tk.face = Math.atan2(type === 'throw' ? -Math.sign(y) : -b.y, d * HL - b.x); if (type === 'throw') tk.face = -Math.sign(y) * Math.PI / 2;
  M.owner = tk; M.poss = M.lastT = team; M.dead = { type, team, taker: tk, x: b.x, y: b.y }; banner(DEADN[type], 1.3); setState('set'); if (A.human) A.ctrl = tk; autoCtrl(); M.rec.length = 0;
}
// ---------- удары по мячу ----------
function kick(p, vx, vy, vz, pose = 'kick') {
  const b = M.b; M.owner = null; M.recv = null; b.vx = vx; b.vy = vy; b.vz = vz; if (b.z < .05) b.z = .05; p.cool = .4; p.act = null; act(p, pose, .3); p.face = Math.atan2(vy, vx); p.hold = 0;
  M.lastT = M.poss = p.t; M.lastP = p; M.kickT = 0; M.shot = null; M.aimS = undefined; M.fk = 0; M.safe = 0; const dead = M.state === 'set' ? M.dead.type : null; M.off.clear();
  if (!['throw', 'corner', 'goal'].includes(dead)) { const T = M.teams[p.t], ln = offLine(p.t); for (const q of T.P) if (!q.out && q !== p && q.x * T.dir > ln + .35) M.off.add(q); }
  if (M.state === 'set') { M.fromDead = dead; setState('play'); } M.fresh = 0; snd('kick', clamp(hyp(vx, vy) / 28, .25, 1));
}
function offLine(t) { const T = M.teams[t], xs = M.teams[1 - t].P.filter(p => !p.out).map(p => p.x * T.dir).sort((a, b) => b - a); return Math.max(xs[1] === undefined ? 50 : xs[1], M.b.x * T.dir, 0); }
function groundTo(p, x, y, end = 6) { const b = M.b, d = hyp(x - b.x, y - b.y) || 1, v = clamp(Math.sqrt(end * end + 9.2 * d), 8, 25); kick(p, (x - b.x) / d * v, (y - b.y) / d * v, .4); return d / v * 1.25; }
function lobTo(p, x, y, low = 1, pose) { const b = M.b, d = hyp(x - b.x, y - b.y) || 1, T = (.55 + d * .034) * low; kick(p, (x - b.x) / T, (y - b.y) / T, G * T / 2 - b.z / T, pose); return T; }
function doShot(p, pw, ay, pose) {
  const T = M.teams[p.t], b = M.b, gx = T.dir * HL, d = hyp(gx - b.x, b.y), sp = (12.5 + 9.5 * pw) * (.9 + p.sh * .12), near = all().filter(q => q.t !== p.t && hyp(q.x - p.x, q.y - p.y) < 2).length;
  const e = (.35 + d * .062 + near * .5) * (1.55 - p.sh) * (T.human ? 1.3 + pw * .6 : M.D.err) * (pose ? 1.3 : 1); let ty = ay + gauss() * e * 1.7, tz = (pw < .72 ? .15 + pw * 2.1 : 1.65 + (pw - .72) * 6.5) + gauss() * e * .75;
  const t = d / sp; kick(p, (gx - b.x) / t, (ty - b.y) / t, Math.max(.2, (Math.max(tz, .1) - b.z) / t + G * t / 2), pose || 'kick'); M.shot = { t: p.t, p, d }; M.stats.shots[p.t]++; M.excite = 1; snd('ooh'); FX.dust(p.x, p.y, 6); }
function doFree(p, pw, ay) { // штрафной: навесная дуга через стенку
  const T = M.teams[p.t], b = M.b, gx = T.dir * HL, d = hyp(gx - b.x, b.y), sp = 13 + 5.5 * pw + (d - 18) * .35, e = (.25 + d * .022) * (1.5 - p.sh), t = d / sp, ty = clamp(ay, -3.1, 3.1) + gauss() * e, tz = Math.max(.1, .2 + pw * 2.6 + gauss() * e * .5);
  kick(p, (gx - b.x) / t, (ty - b.y) / t, tz / t + G * t / 2); M.fk = 1; M.shot = { t: p.t, p, d }; M.stats.shots[p.t]++; M.excite = 1; snd('ooh'); }
function passScore(p, q, tx, ty) { // насколько хорош пас на q
  const T = M.teams[p.t], b = M.b, d = hyp(tx - b.x, ty - b.y); if (d < 4) return -99; let lane = 9, sp = 9;
  for (const o of M.teams[1 - p.t].P) { if (o.out) continue; const t = clamp(((o.x - b.x) * (tx - b.x) + (o.y - b.y) * (ty - b.y)) / (d * d), 0, 1); lane = Math.min(lane, hyp(o.x - b.x - (tx - b.x) * t, o.y - b.y - (ty - b.y) * t) - t * .6); sp = Math.min(sp, hyp(o.x - tx, o.y - ty)); }
  return clamp(lane, 0, 5) * 2.2 + clamp(sp, 0, 7) * .7 + (tx - b.x) * T.dir * .26 - Math.abs(d - 15) * .16 - (q.x * T.dir > offLine(p.t) + .2 ? 40 : 0) - (q.role === 'GK' ? 9 : 0) - (lane < 1.1 ? 5 : 0);
}
function laneOf(t, x, y) { // насколько свободна линия паса: расстояние до ближайшего соперника
  const b = M.b, dx = x - b.x, dy = y - b.y, L = dx * dx + dy * dy || 1; let m = 9; for (const o of M.teams[1 - t].P) { if (o.out) continue; const k = clamp(((o.x - b.x) * dx + (o.y - b.y) * dy) / L, 0, 1); if (k > .04) m = Math.min(m, hyp(o.x - b.x - dx * k, o.y - b.y - dy * k)); } return m; }
function pass(p, kind, ax, ay, pw = .4) { // kind: pass | thru | lob ; (ax,ay) — прицел. Мяч всегда адресован партнёру
  const T = M.teams[p.t], an = hyp(ax, ay) > .3 ? Math.atan2(ay, ax) : p.face, thr = M.state === 'set' && M.dead.type === 'throw', want = kind === 'lob' ? 16 + pw * 30 : 0; let best = null, bs = 1e9;
  for (const q of T.P) { if (q === p || q.out || q.role === 'GK') continue; const d = hyp(q.x - p.x, q.y - p.y), a = angD(Math.atan2(q.y - p.y, q.x - p.x), an); if (d < 2.5 || (thr && d > 26)) continue; const ln = laneOf(p.t, q.x, q.y);
    const s = a * 20 + (a > 1.1 ? 14 : 0) + (kind === 'lob' ? Math.abs(d - want) * .8 : Math.abs(d - 10) * .6) + (ln < 1.6 ? (kind === 'lob' ? 3 : 11) : 0) - Math.min(ln, 5) * 1.2 + (q.x * T.dir > offLine(p.t) + .2 ? 16 : 0); if (s < bs) { bs = s; best = q; } }
  if (!best) { const x = clamp(p.x + Math.cos(an) * 10, -51, 51), y = clamp(p.y + Math.sin(an) * 10, -33, 33); thr ? lobTo(p, x, y, .8, 'throw') : groundTo(p, x, y); return; }
  const e = (1.06 - p.te) * 1.4, d = hyp(best.x - p.x, best.y - p.y), air = kind === 'lob' || thr, t = air ? .6 + d * .034 : d / 14; let tx = best.x + best.vx * t * .85, ty = best.y + best.vy * t * .85;
  if (kind === 'thru') { tx += T.dir * (3.5 + d * .12); ty += Math.sin(an) * 1.5; }
  tx = clamp(tx + gauss() * e, -50.5, 50.5); ty = clamp(ty + gauss() * e, -32, 32);
  if (thr) lobTo(p, tx, ty, .8, 'throw'); else if (kind === 'lob') lobTo(p, tx, ty); else if (laneOf(p.t, tx, ty) < 1.3 && d > 9) lobTo(p, tx, ty, .82); else groundTo(p, tx, ty, kind === 'thru' ? 4 : 6.5);
  M.recv = best; M.safe = .85; if (T.human) { T.ctrl = best; if (p.role !== 'D') p.run = 1.7; }
}
// ---------- позиционная игра ----------
function target(p, att) {
  const T = M.teams[p.t], d = T.dir, b = M.b, bp = b.x * d / HL, [, hy] = [0, p.hy * d];
  if (p.role === 'GK') { const gx = -d * HL, ex = b.x - gx, r = clamp(hyp(ex, b.y) * .14, 1, 5.5), q = hyp(ex, b.y) || 1; return [gx + ex / q * r, clamp(b.y / q * r, -3.2, 3.2)]; }
  let x = p.hx * 34 + (T.tac || 0) * 5 + bp * (p.role === 'D' ? 27 : 32) + (att ? (p.role === 'F' ? 15 : 10) : -5), y = hy * (att ? 29 : 22) + b.y * (att ? .14 : .36);
  if (att) { const tt = M.t * .5 + p.i * 2; x += Math.sin(tt) * 3.5; y += Math.cos(tt * .8) * 3; if (p.role === 'F' && bp > .3) { x = Math.max(x, 39 + (p.i % 2) * 3); y *= .8; } if (p.role === 'M' && bp > .5) x = Math.min(x, 40); x = Math.min(x, Math.max(offLine(p.t) - .8, -20)); }
  else if (p.role === 'D') x = Math.min(x, b.x * d - 3 > -44 ? Math.max(b.x * d - 4, -44) : -44);
  return [clamp(x, -47, 47) * d, clamp(y, -32, 32)];
}
function intercept(p, sp = 7) { const b = M.b; let x = b.x, y = b.y, z = b.z, vx = b.vx, vy = b.vy, vz = b.vz; for (let t = 0; t < 3.4; t += .1) { if (z < 1.9 && hyp(x - p.x, y - p.y) / sp <= t + .05) return [x, y, t]; if (z > .05 || vz > .1) { vz -= G * .1; z += vz * .1; if (z < 0) { z = 0; vz = -vz * .5; if (vz < 1) vz = 0; vx *= .8; vy *= .8; } } else { const v = hyp(vx, vy), k = v ? Math.max(0, 1 - (3.6 + v * .12) * .1 / v) : 0; vx *= k; vy *= k; } x += vx * .1; y += vy * .1; } return [x, y, 3.4 + hyp(x - p.x, y - p.y) / sp]; }
const go = (p, x, y, spr = 0, stop = .4) => { const dx = x - p.x, dy = y - p.y, d = hyp(dx, dy); if (d < stop) { p.dx = p.dy = 0; return; } const m = Math.min(1, d / 2.2); p.dx = dx / d * m; p.dy = dy / d * m; p.spr = spr; };
function autoCtrl(force) { // за кого играет человек
  for (const T of M.teams) { if (!T.human) continue; if (M.owner && M.owner.t === T.i) { T.ctrl = M.owner; continue; } if (M.recv && M.recv.t === T.i) { T.ctrl = M.recv; continue; }
    const L = T.P.filter(p => !p.out && p.role !== 'GK' && !p.stun).map(p => [p, intercept(p)[2] + (M.owner ? hyp(p.x - M.b.x, p.y - M.b.y) * .1 + ((p.x - M.b.x) * T.dir > 1 ? .6 : 0) : 0)]).sort((a, b) => a[1] - b[1]); if (!L.length) continue;
    if (force === T.i) { T.ctrl = L[0][0] === T.ctrl && L[1] ? L[1][0] : L[0][0]; T.lock = 1.2; } else if (!T.ctrl || T.ctrl.out || T.ctrl.role === 'GK' || (!(T.lock > 0) && L[0][0] !== T.ctrl && (L.find(l => l[0] === T.ctrl) || [0, 9])[1] > L[0][1] + .7)) T.ctrl = L[0][0]; }
}
function think() {
  const b = M.b, o = M.owner;
  for (const T of M.teams) {
    const att = M.poss === T.i, F = T.P.filter(p => !p.out && p.role !== 'GK'), foe = M.teams[1 - T.i].P.filter(p => !p.out && p.role !== 'GK');
    const chase = F.filter(p => !p.stun).map(p => [p, o ? hyp(p.x - b.x, p.y - b.y) + ((p.x - b.x) * T.dir > 0 ? 3 : 0) : intercept(p, 6.2 + p.sp)[2]]).sort((x, y) => x[1] - y[1]);
    const n1 = chase[0] && chase[0][0], n2 = chase[1] && chase[1][0], marked = new Set();
    for (const p of F) { if (p.stun > 0 || p === o) continue; if (T.human && p === T.ctrl && M.state === 'play') continue; p.spr = 0; let [x, y] = target(p, att); if (p.run > 0) { p.run -= DT; if (att && M.recv !== p) { go(p, clamp(p.x + T.dir * 9, -46, 46), p.y * .97, p.x * T.dir < offLine(T.i) - 1 ? 1 : 0); continue; } }
      if (M.state === 'play' && !o && p === n1 && M.recv && M.recv.t !== T.i && M.kickT < 1.6) { go(p, M.recv.x - T.dir * 1.2, M.recv.y, 1, .3); continue; }
      if (M.state === 'play' && !o && (M.recv === p || (p === n1 && !(M.recv && M.recv.t === T.i)))) { const q = intercept(p, 6.4 + p.sp); go(p, q[0], q[1], 1, .15); continue; }
      if (M.state === 'play' && o && o.t !== T.i && !o.hold) {
        if (p === n1 && !(T.human && T.ctrl && hyp(T.ctrl.x - b.x, T.ctrl.y - b.y) < 4)) { const k = hyp(p.x - o.x, p.y - o.y); go(p, b.x + o.vx * k * .06 - T.dir * (k > 4 ? 1.2 : 0), b.y + o.vy * k * .06, k > 2.5 ? 1 : 0, .1);
          if (!p.act && k < 2.6 && k > 1.2 && rnd() < .004 * M.D.steal && o.x * -T.dir > -20) slide(p, Math.atan2(b.y - p.y, b.x - p.x)); continue; }
        if (p === n2) { const near = o.x * -T.dir > -30 && Math.abs(o.x + T.dir * HL) < 34; go(p, b.x - T.dir * (near ? 2.2 : 5), b.y * (near ? .93 : .82), 1); continue; }
        if (!T.human && p.role === 'D' && hyp(b.x + T.dir * HL, b.y) < 24 && hyp(p.x - b.x, p.y - b.y) < 9 && (p.x - b.x) * T.dir < 1) { go(p, b.x - T.dir * 1, b.y * .96, 1, .1); continue; }
        if (p.role !== 'F') { let m = null, md = 10; for (const q of foe) if (q !== o && !marked.has(q) && q.x * T.dir < 5) { const k = hyp(q.x - x, q.y - y); if (k < md) { md = k; m = q; } } if (m) { marked.add(m); x = x * .35 + (m.x - T.dir * 1.6) * .65; y = y * .35 + m.y * .92 * .65; } }
      }
      const k = hyp(x - p.x, y - p.y); go(p, x, y, k > 9 ? 1 : 0, 1);
    }
    keeper(T);
  }
  if (o && !(M.teams[o.t].human && M.teams[o.t].ctrl === o) && M.state === 'play' && o.role !== 'GK') aiBall(o);
}
function aiBall(p) {
  const T = M.teams[p.t], d = T.dir, gx = d * HL, g = hyp(gx - p.x, p.y), foe = M.teams[1 - p.t].P.filter(q => !q.out && !q.stun);
  let pr = 99, pf = null; for (const q of foe) { const k = hyp(q.x + q.vx * .2 - p.x, q.y + q.vy * .2 - p.y); if (k < pr && q.role !== 'GK') { pr = k; pf = q; } }
  p.dec -= DT; if (p.dec <= 0) { p.dec = M.D.dec * rnd(.7, 1.4) * (T.human ? .8 : 1);
    const ang = Math.abs(p.y) < 6 + (52 - Math.abs(p.x)) * .9; if (g < 27 && ang && rnd() < (g < 12 ? .9 : g < 18 ? .6 : .2)) { const gk = M.teams[1 - p.t].P[0]; doShot(p, clamp(.25 + g * .017 + gauss() * .15, .1, .85), gk.y > 0 ? -2.7 : 2.7); return; }
    let best = null, bs = -99; for (const q of T.P) if (q !== p && !q.out) { const t = hyp(q.x - p.x, q.y - p.y) / 15, s = passScore(p, q, q.x + q.vx * t, q.y + q.vy * t) + gauss() * 2.5; if (s > bs) { bs = s; best = q; } }
    if (Math.abs(p.y) > 15 && p.x * d > 38 && rnd() < .7) { const q = T.P.filter(q => q !== p && q.x * d > 33 && Math.abs(q.y) < 13)[0]; lobTo(p, d * rnd(41, 46), q ? q.y * .8 : 0, .85); M.recv = q || null; if (q && T.human) T.ctrl = q; return; }
    if (best && ((pr < 2.6 && bs > 4 && rnd() < .55) || (bs > 14 && rnd() < .22) || (pr < 1.6 && rnd() < .4))) { const lane = passScore(p, best, best.x, best.y), ds = hyp(best.x - p.x, best.y - p.y), t = ds / 15, thru = best.role === 'F' && rnd() < .35, e = (1.1 - p.te) * 5 * M.D.err;
      const tx = clamp(best.x + best.vx * t + (thru ? d * 5 : 0) + gauss() * e, -51, 51), ty = clamp(best.y + best.vy * t + gauss() * e, -32.5, 32.5); if (lane < 4 && ds > 16) lobTo(p, tx, ty); else groundTo(p, tx, ty); M.recv = best; M.safe = .72; if (T.human) T.ctrl = best; return; }
    let a = Math.atan2((g < 30 ? 0 : p.hy * d * 20) * .5 - p.y * (g < 30 ? 1 : .5), gx - p.x), bb = a, bv = -99; for (let i = -4; i <= 4; i++) { const q = a + i * .38; let v = -Math.abs(i) * .7; const nx = p.x + Math.cos(q) * 4.5, ny = p.y + Math.sin(q) * 4.5; for (const f of foe) { const k = hyp(f.x - nx, f.y - ny); if (k < 5) v -= (5 - k); } if (Math.abs(ny) > 32) v -= 6; if (v > bv) { bv = v; bb = q; } } p.want = bb;
  }
  const w = p.want === undefined ? (d > 0 ? 0 : Math.PI) : p.want; p.dx = Math.cos(w); p.dy = Math.sin(w); p.spr = pr > 3.5 || (pf && (pf.x - p.x) * d < 0) ? 1 : 0;
}
function keeper(T) {
  const p = T.P[0], b = M.b, d = T.dir, gx = -d * HL; if (p.out || p.stun > 0) return; p.spr = 0;
  if (M.owner === p) { p.dx = p.dy = 0; if (M.state === 'play') { p.hold += DT; if (T.human) T.ctrl = p; if (p.hold > (T.human ? 4 : 1.3)) distribute(p); } return; }
  if (p.act && p.act.n.startsWith('dive')) return;
  const pen = M.pk && M.kickT < 1.2; const tg = (gx + d * .8 - b.x) / (b.vx || 1e-6), inc = !M.owner && b.vx * -d > 4 && tg > 0 && tg < 1.7;
  if (M.state === 'play' && inc && !pen) { const y = b.y + b.vy * tg, z = b.z + b.vz * tg - G * tg * tg / 2; if (Math.abs(y) < GW + 1.6 && z < 3.4) { if (M.kickT < (M.fk ? .5 : .16) + .12 / M.D.gk * (T.human ? 1 : 1)) return; const dy = y - p.y;
      if (Math.abs(dy) > .7 && tg < .62) { const v = clamp(Math.abs(dy) / Math.max(tg, .15), 2, 6.3 * (.86 + T.info.df / 600) * (T.human ? 1 : M.D.gk)); dive(p, Math.sign(dy), v, z); } else { p.dx = clamp((gx + d * .8 - p.x) * .6, -.5, .5); p.dy = clamp(dy * 1.6, -1, 1); p.spr = 1; } return; } }
  if (pen || (M.state === 'set' && M.dead.type === 'pen')) { p.dx = p.dy = 0; return; }
  const bd = hyp(b.x - p.x, b.y - p.y), inBox = Math.abs(b.x - gx) < 15 && Math.abs(b.y) < 18; // выход из ворот
  if (M.state === 'play' && inBox && M.poss !== T.i) { let nd = 99, od = 99; for (const q of T.P) if (q !== p && !q.out) nd = Math.min(nd, hyp(q.x - b.x, q.y - b.y)); for (const q of M.teams[1 - T.i].P) if (!q.out) od = Math.min(od, hyp(q.x - b.x, q.y - b.y)); if ((!M.owner && bd < od + 1.5) || (M.owner && bd < (T.human ? 9 : 12) && nd > (T.human ? 2.2 : 1.5))) { const q = M.owner ? [b.x, b.y] : intercept(p, 6); go(p, q[0], q[1], 1, .1); return; } }
  if (T.human && T.kout && M.owner && M.owner.t !== T.i && bd < 32 && M.state === 'play') { go(p, b.x, b.y, 1, .1); return; }
  const [x, y] = target(p); go(p, x, y, hyp(x - p.x, y - p.y) > 3 ? 1 : 0, .2);
}
function dive(p, s, v, z = 1) { act(p, s * Math.cos(p.face) > 0 ? 'diveR' : 'diveL', .75); p.vy = s * v; p.vx = 0; p.dz = clamp(z, .2, 2); p.dvy = p.vy; }
function distribute(p) { const T = M.teams[p.t]; if (T.P.filter(q => !q.out).length < 2) { lobTo(p, p.x + T.dir * 30, rnd(-15, 15)); return; } const Q = T.P.filter(q => q !== p && !q.out).map(q => [q, passScore(p, q, q.x, q.y) + gauss() * 3 + (q.role === 'M' ? 3 : 0)]).sort((a, b) => b[1] - a[1])[0][0], d = hyp(Q.x - p.x, Q.y - p.y); d > 22 ? lobTo(p, Q.x + T.dir * 2, Q.y) : groundTo(p, Q.x, Q.y); M.recv = Q; if (T.human) T.ctrl = Q; }
function slide(p, a) { if (p.act || p.stun > 0) return; act(p, 'slide', .62); p.face = a; p.vx = Math.cos(a) * 9; p.vy = Math.sin(a) * 9; p.hit = 0; FX.turf(p.x + Math.cos(a) * .6, p.y + Math.sin(a) * .6, a); snd('slide'); }
function foul(p, v) {
  M.stats.fouls[p.t]++; act(v, 'down', 1.4); v.stun = 1.4; const T = M.teams[v.t], d = T.dir, box = v.x * d > 36 && Math.abs(v.y) < 20.15, last = box || rnd() < .4; callDead(box ? 'pen' : 'free', v.t, box ? d * 41.5 : clamp(v.x, -51, 51), box ? 0 : clamp(v.y, -33, 33));
  if (last && rnd() < .55) { p.yc++; if (p.yc > 1) { p.out = true; p.x = 0; p.y = 60; if (M.teams[p.t].ctrl === p) M.teams[p.t].ctrl = null; } M.card = { p, red: p.yc > 1, t: 2.4 }; }
}
function gain(p) { // игрок получил мяч
  const T = M.teams[p.t]; if (M.off.has(p)) { M.off.clear(); callDead('offside', 1 - p.t, p.x, p.y); return; } M.off.clear(); if (M.shot && M.shot.t !== p.t && p.role === 'GK') { M.stats.on[M.shot.t]++; snd('ooh'); } M.shot = null;
  if (T.human && M.poss !== p.t && M.state === 'play') ev('win'); M.owner = p; M.poss = M.lastT = p.t; M.lastP = p; M.recv = null; M.pk = 0; p.dec = rnd(.1, .35); p.want = undefined; if (p.role === 'GK') { p.hold = .01; M.b.z = .8; } else p.hold = 0; if (T.human) { T.ctrl = p; } M.b.vx = M.b.vy = M.b.vz = 0;
  if (T.human && T.buf && T.buf.t > 0 && p.role !== 'GK') { const q = T.buf; T.buf = null; q.k === 'shot' ? doShot(p, q.p, q.ay) : pass(p, q.k, q.ax, q.ayy, q.p); }
}
// ---------- управление человека ----------
function human(T, I) {
  T.tk = 0; if (!(I.thruHold)) T.kout = false; if (M.shot && M.shot.t === T.i && !M.pk && !M.owner && M.kickT < .7 && M.state === 'play') { const q = Math.abs(I.y) > .4 ? Math.sign(I.y) : 0; if (M.aimS === undefined) M.aimS = q; if (!q) M.aimS = 0; if (q && q !== M.aimS) M.b.vy += I.y * 7 * DT; if (I.x * T.dir < -.5) M.b.vz -= 3.5 * DT; }
  const p = T.ctrl; T.lock -= DT; if (T.buf) T.buf.t -= DT; if (!p || p.out) return; const mv = hyp(I.x, I.y) > .25, own = M.owner === p, set = M.state === 'set';
  const aimY = () => Math.abs(I.y) > .3 ? Math.sign(I.y) * 2.9 : (M.teams[1 - T.i].P[0].y > 0 ? -2.2 : 2.2);
  if (set) { if (!own) return; if (M.dead.type === 'pen' || M.shootout) { if (I.shotDown) T.ch = Math.min(1, (T.ch || 0) + DT / .75); if (I.shotUp) { penKick(p, T.ch || .1, Math.abs(I.y) > .25 ? clamp(I.y, -1, 1) * 3.2 : 0); T.ch = 0; } return; } if (M.st < .35) return; if (mv && M.dead.type !== 'kick') p.face = Math.atan2(I.y, I.x); }
  else if (p.stun > 0 || p.act && p.act.n === 'slide') return;
  if (!set) { if (mv) { const n = Math.max(1, hyp(I.x, I.y)); p.dx = I.x / n; p.dy = I.y / n; p.spr = I.sprint ? 1 : 0; ev(p.spr ? 'spr' : 'run'); if (p.spr) ev('run'); } else { p.dx = p.dy = 0; }
    if (!M.owner && M.recv === p) { const q = intercept(p, 6.6), a = Math.atan2(q[1] - p.y, q[0] - p.x); if (!mv || angD(a, Math.atan2(I.y, I.x)) < 1.2) go(p, q[0], q[1], 1, .15); } }
  if (!I.lobDown && !I.lobUp) T.noL = 0; if (!I.shotDown && !I.shotUp) T.noS = 0; // кнопка, зажатая без мяча, не бьёт после отбора
  if (!own && !M.owner && M.recv !== p && I.tkl && !set) { const q = intercept(p, 6.8); go(p, q[0], q[1], 1, .1); }
  if (own || M.recv === p || (!M.owner && hyp(p.x - M.b.x, p.y - M.b.y) < 5)) {
    const fire = (k, pw) => { ev(k); if (own) { if (k === 'shot' && M.state === 'set' && ['throw', 'goal', 'kick'].includes(M.dead.type)) k = 'lob'; k === 'shot' ? (M.state === 'set' && hyp(T.dir * HL - M.b.x, M.b.y) < 34 ? doFree(p, pw, aimY()) : doShot(p, pw, aimY())) : pass(p, k, I.x, I.y, pw); } else T.buf = { k, p: pw, ax: I.x, ayy: I.y, ay: aimY(), t: .7 }; };
    if (I.pass) return fire('pass', .4); if (I.thru) return fire('thru', .4);
    if (I.shotDown && !T.noS) T.ch = Math.min(1, (T.ch || 0) + DT / 1.05); if (I.shotUp && !T.noS) { const c = T.ch || .1; T.ch = 0; return fire('shot', c); }
    if (I.lobDown && !T.noL) T.cl = Math.min(1, (T.cl || 0) + DT / .8); if (I.lobUp && !T.noL) { const c = T.cl || .1; T.cl = 0; return fire('lob', c); }
  } else { T.ch = T.cl = 0; T.noS = I.shotDown ? 1 : 0; T.noL = I.lobDown ? 1 : 0; if (I.tkl && !set && !p.act) { T.tk = 1; const o = M.owner; if (o && o.t !== T.i && !o.hold) { const k = hyp(p.x - o.x, p.y - o.y); go(p, M.b.x + o.vx * k * .07, M.b.y + o.vy * k * .07, 1, .05); } else if (!o) { const q = intercept(p, 6.8); go(p, q[0], q[1], 1, .1); } } if (I.sw) { autoCtrl(T.i); ev('sw'); } if (I.shotPress) ev('slide'), slide(p, mv ? Math.atan2(I.y, I.x) : p.face); T.kout = !!I.thruHold; if (I.press) { const q = T.P.filter(q => q !== p && !q.out && q.role !== 'GK' && !q.stun).sort((a, c) => hyp(a.x - M.b.x, a.y - M.b.y) - hyp(c.x - M.b.x, c.y - M.b.y))[0]; if (q) go(q, M.b.x, M.b.y, 1, .1); } }
}
// ---------- физика ----------
function movePlayers() {
  const A = all(), o = M.owner; for (const p of A) {
    p.cool -= DT; if (p.stun > 0) p.stun -= DT; if (p.act) { p.act.t += DT; if (p.act.t >= p.act.d) { const n = p.act.n; p.act = null; if (n === 'slide') p.stun = .35; if (n.startsWith('dive')) p.stun = .25; } }
    if (p.act && p.act.n === 'slide') { p.vx *= .972; p.vy *= .972; } else if (p.act && p.act.n.startsWith('dive')) { p.vy = p.dvy * (p.act.t < .5 ? 1 : .3); p.vx *= .9; }
    else if (p.stun > 0) { p.vx *= .85; p.vy *= .85; }
    else { p.sta = clamp(p.sta + (p.spr && hyp(p.vx, p.vy) > 4 ? -DT / 16 : DT / 26), 0, 1); const rn = (p.spr && p.sta > .04 ? 7.3 : 5.5) * (.88 + .12 * Math.min(1, p.sta * 3)) * (.82 + p.sp * .22) * (p === o ? .95 : 1) * (M.teams[p.t].human ? 1 : M.D.spd) * (M.o.weather === 'rain' ? .96 : M.o.weather === 'snow' ? .93 : 1), k = 1 - Math.exp(-DT * 9); p.vx += (p.dx * rn - p.vx) * k; p.vy += (p.dy * rn - p.vy) * k; const v = hyp(p.vx, p.vy); if (v > .7) { const a = Math.atan2(p.vy, p.vx), df = Math.atan2(Math.sin(a - p.face), Math.cos(a - p.face)); p.face += df * .28; } else if (!(p === o && M.state === 'set') && M.state !== 'intro') { const a = Math.atan2(M.b.y - p.y, M.b.x - p.x); if (p !== o) p.face += Math.atan2(Math.sin(a - p.face), Math.cos(a - p.face)) * .1; } if (p.role === 'GK' && p !== o && hyp(M.b.x - p.x, M.b.y - p.y) < 28 && v < 4) { const a = Math.atan2(M.b.y - p.y, M.b.x - p.x); p.face = a; } }
    p.x += p.vx * DT; p.y += p.vy * DT; p.ph += hyp(p.vx, p.vy) * DT * 3.1; if (M.state !== 'over') { p.x = clamp(p.x, -HL - 2.5, HL + 2.5); p.y = clamp(p.y, -HW - 1.5, HW + 1.5); }
  }
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const a = A[i], c = A[j], dx = c.x - a.x, dy = c.y - a.y, d = hyp(dx, dy); if (d < .75 && d > .001 && !a.act && !c.act) { const k = (.75 - d) / 2 / d; a.x -= dx * k; a.y -= dy * k; c.x += dx * k; c.y += dy * k; } }
}
function ballStep() {
  const b = M.b, o = M.owner; M.kickT += DT; const px = b.x, py = b.y, pz = b.z;
  if (o) { if (M.state === 'set') { if (M.dead.type === 'throw') { b.x = o.x; b.y = o.y; b.z = 2; } return; }
    if (o.role === 'GK' && o.hold) { b.x = o.x + Math.cos(o.face) * .4; b.y = o.y + Math.sin(o.face) * .4; b.z = 1.15; return; }
    const v = hyp(o.vx, o.vy), r = .5 + (v > 1 ? .28 + .3 * Math.abs(Math.sin(o.ph * .5)) * v / 6 : 0), tx = o.x + Math.cos(o.face) * r, ty = o.y + Math.sin(o.face) * r; b.x += (tx - b.x) * .38; b.y += (ty - b.y) * .38; b.z = 0; b.rot += v * DT * 3; b.vx = o.vx; b.vy = o.vy;
    if (M.state === 'play') for (const q of M.teams[1 - o.t].P) { if (q.out || q.stun > 0 || q.act || q.cool > 0) continue; const d = hyp(q.x - b.x, q.y - b.y); if (q.role === 'GK' && d < 1.15) { gain(q); return; } if (d < (M.teams[q.t].tk && q === M.teams[q.t].ctrl ? 1.2 : 1.05)) { const hum = M.teams[q.t].human, tk = hum && M.teams[q.t].tk && q === M.teams[q.t].ctrl, rate = (tk ? 1.45 : hum ? .6 : 1.35) * Math.pow(q.df / o.te, 2) * (hum ? 1 : M.D.steal * 2.3) * (o.spr ? 1.25 : .9) * (!hum && hyp(M.teams[o.t].dir * HL - b.x, b.y) < 24 ? 1.6 : 1); if (rnd() < rate * DT) { o.cool = .55; o.stun = .25; if (rnd() < .65) { gain(q); q.cool = 0; } else { M.owner = null; M.lastT = q.t; M.lastP = q; const a = q.face + rnd(-.8, .8); b.vx = Math.cos(a) * 6; b.vy = Math.sin(a) * 6; q.cool = .15; } snd('kick', .25); return; } } }
  } else {
    if (b.z > .02 || b.vz > .05) { b.vz -= G * DT; b.z += b.vz * DT; if (b.z <= 0) { b.z = 0; if (b.vz < -1.2) { b.vz *= -(M.o.weather === 'rain' ? .42 : M.o.weather === 'snow' ? .36 : .54); b.vx *= .82; b.vy *= .82; if (b.vz > 1.5) snd('kick', .12); if (M.o.weather === 'rain') FX.splash(b.x, b.y); } else b.vz = 0; } }
    else { const v = hyp(b.vx, b.vy); if (v > 0) { const k = Math.max(0, 1 - ((M.o.weather === 'rain' ? 2.9 : M.o.weather === 'snow' ? 4.8 : 3.6) + v * .12) * DT / v); b.vx *= k; b.vy *= k; } }
    b.x += b.vx * DT; b.y += b.vy * DT; b.rot += hyp(b.vx, b.vy) * DT * 3;
    if (M.inNet) { const s = M.inNet; if (Math.abs(b.x) > HL + 1.7) { b.x = s * (HL + 1.7); b.vx *= -.1; b.vy *= .5; } if (Math.abs(b.x) < HL + .3) b.x = s * (HL + .3); if (Math.abs(b.y) > GW - .2) { b.y = Math.sign(b.y) * (GW - .2); b.vy = 0; } if (b.z > GH - .2) { b.z = GH - .2; b.vz = 0; } return; }
    if (M.state === 'play') {
      for (const p of all()) { if (p.act && p.act.n === 'slide' && !p.hit && hyp(p.x + Math.cos(p.face) * .7 - b.x, p.y + Math.sin(p.face) * .7 - b.y) < .9 && b.z < .8) { p.hit = 1; b.vx = Math.cos(p.face) * 8; b.vy = Math.sin(p.face) * 8; M.lastT = p.t; M.lastP = p; M.recv = null; M.off.clear(); continue; }
        if (p.cool > 0 || p.stun > 0 || (p.act && !p.act.n.startsWith('dive'))) continue; const gk = p.role === 'GK' && Math.abs(p.x) > 35.5, dv = p.act && p.act.n.startsWith('dive'); let ex = p.x, ey = p.y; if (dv) ey += Math.sign(p.dvy) * .7;
        const d = hyp(ex - b.x, (ey - b.y) * (dv ? .75 : 1)), v = hyp(b.vx, b.vy), rv = v; if (d > (gk ? 1.12 : .85) + (v > 14 ? .1 : 0) || b.z > (gk ? 2.55 : M.fk && M.kickT < 1.1 ? 1.95 : 2.3)) continue;
        if (gk && M.lastT !== p.t) { const hard = v > 23 ? .5 : v > 18 ? .72 : .94; if (dv && rnd() < (M.teams[p.t].human ? .1 : .055 / M.D.gk) * (.4 + Math.abs(p.dvy) / 4)) { p.cool = .3; continue; } if (rnd() < hard * (dv ? .9 : 1)) { gain(p); return; } if (M.shot) M.stats.on[M.shot.t]++; M.shot = null; const sy = dv && p.dvy ? Math.sign(p.dvy) : Math.sign(b.y - p.y) || 1, wide = rnd() < .6; const gd = M.teams[p.t].dir; if (wide) { b.z = Math.max(b.z, 1.2); b.vx = -gd * Math.min(5, Math.max(.4, HL - Math.abs(b.x)) / .34); b.vy = sy * 2.5; b.vz = 6.8; } else { b.vx = gd * .3 * v; b.vy = sy * v * .5; b.vz = rnd(1, 2.4); } p.cool = .5; M.lastT = p.t; M.lastP = p; M.recv = null; M.off.clear(); M.pk = 0; snd('kick', .6); snd('ooh'); return; }
        if (M.recv && M.recv.t !== p.t && !gk && M.kickT < 2.2 && rnd() < M.safe) { p.cool = .4; continue; }
        if (b.z > 1.25) { if (gk) { gain(p); return; } header(p); return; }
        const mine = M.recv === p; if (rv > (mine ? 25 : 16) && p.t !== M.lastT) { if (rnd() < .5) { p.cool = .25; continue; } b.vx *= -.25; b.vy = b.vy * .4 + rnd(-4, 4); b.vz = rnd(0, 3); p.cool = .3; M.lastT = p.t; M.lastP = p; M.off.clear(); M.recv = null; snd('kick', .4); return; } if (rv > 25) { continue; }
        if (M.recv && !mine && p.t === M.recv.t && hyp(M.recv.x - b.x, M.recv.y - b.y) < 2.5) continue; gain(p); return; }
    }
  }
  // слайды по владельцу
  if (M.state === 'play' && M.owner && !M.owner.hold) { const w = M.owner; for (const p of M.teams[1 - w.t].P) { if (!p.act || p.act.n !== 'slide' || p.hit) continue; const fx = p.x + Math.cos(p.face) * .8, fy = p.y + Math.sin(p.face) * .8, db = hyp(fx - b.x, fy - b.y), dm = hyp(fx - w.x, fy - w.y), behind = angD(p.face, w.face) < .9; if (db < 1.05 && !(behind && dm < db && rnd() < .7)) { p.hit = 1; M.owner = null; w.cool = .6; if (dm < .7 && rnd() < .5) { act(w, 'down', .7); w.stun = .7; } else w.stun = .3; if (rnd() < .4) { p.act = null; gain(p); return; } b.vx = Math.cos(p.face) * 8; b.vy = Math.sin(p.face) * 8; M.lastT = p.t; M.lastP = p; snd('kick', .5); return; } if (dm < .75) { p.hit = 1; foul(p, w); return; } } }
  // линии и ворота
  if (M.state !== 'play') return;
  if (Math.abs(b.x) > HL && Math.abs(px) <= HL + .01) { const s = Math.sign(b.x), k = clamp((s * HL - px) / ((b.x - px) || 1), 0, 1), y = py + (b.y - py) * k, z = pz + (b.z - pz) * k;
    if (Math.abs(y) < GW + .12 && z < GH + .12 && (Math.abs(y) > GW - .06 || z > GH - .06)) { b.x = s * (HL - .1); b.vx *= -.55; b.vy += rnd(-3, 3); if (z > GH - .06) b.vz = rnd(-1, 3); snd('post'); FX.shake(.18, 2); M.excite = 1; return; }
    if (Math.abs(y) < GW && z < GH) return goal(s); }
  if (Math.abs(b.x) > HL + .25) { const s = Math.sign(b.x), def = M.teams[0].dir === -s ? 0 : 1; if (M.shot) snd('ooh'); if (M.lastT === def) callDead('corner', 1 - def, s * (HL - .3), Math.sign(b.y || 1) * (HW - .3)); else callDead('goal', def, s * 47, Math.sign(b.y || 1) * 5); }
  else if (Math.abs(b.y) > HW + .25) callDead('throw', 1 - M.lastT, clamp(b.x, -51, 51), Math.sign(b.y) * HW);
}
function header(p) {
  const T = M.teams[p.t], d = T.dir, g = hyp(d * HL - p.x, p.y), b = M.b; if (M.off.has(p)) return gain(p); M.recv = null; const wantShot = T.human ? (T.buf && T.buf.t > 0 && T.buf.k === 'shot') || (T.ctrl !== p) || g < 12 : true;
  if (g < 15 && Math.abs(p.y) < 11 && wantShot && M.kickT > .5) { doShot(p, rnd(.05, .4), T.human && T.buf ? T.buf.ay : rnd(-3, 3), 'head'); T.buf = null; return; }
  if (p.x * d < -28) { lobTo(p, p.x + d * rnd(14, 24), clamp(p.y + rnd(-14, 14), -30, 30), .9, 'head'); return; }
  let best = null, bs = -99; for (const q of T.P) if (q !== p && !q.out && q.role !== 'GK') { const k = hyp(q.x - p.x, q.y - p.y); if (k > 20) continue; const s = passScore(p, q, q.x, q.y); if (s > bs) { bs = s; best = q; } } const q = best || { x: p.x + d * 8, y: p.y }; lobTo(p, q.x, q.y, .7, 'head'); M.recv = best; if (best && T.human) T.ctrl = best; if (T.human && p.role !== 'D') p.run = 1.7;
}
function goal(s) {
  const ti = M.teams[0].dir === s ? 0 : 1, p = M.lastP, own = p.t !== ti; M.inNet = s; FX.netHit(); FX.shake(.3, 3); FX.scorePop(); if (M.shot) M.stats.on[ti]++; M.shot = null; M.pk = 0; snd('goal'); snd('whistle'); M.excite = 2.5;
  if (M.shootout) { soResult(true); return; }
  M.score[ti]++; if (M.teams[ti].human) ev('goal'); M.goals.push({ t: ti, name: p.name + (own ? ' (аг)' : ''), min: minute() }); M.scorer = { t: ti, p: own ? M.teams[ti].P[10] : p, own }; setState('goal'); banner('ГОЛ!', 2.2); for (let i = 0; i < 90; i++) M.conf.push({ x: rnd(-200, 200), y: rnd(-160, 0), v: rnd(20, 50), c: pick(['#ff4b3e', '#ffe14a', '#f4f1e2', M.teams[ti].kit[0]]), w: rnd(6) });
}
const HB = [0, 45, 90, 105, 120];
const minute = () => { const m = Math.floor(M.clock) + 1; return clamp(m, HB[M.half - 1] + 1, HB[M.half]) || 120; };
// ---------- пенальти ----------
function penKick(p, pw, ay) { const T = M.teams[p.t], b = M.b, gx = T.dir * HL, sp = 16 + pw * 9, e = (1.4 - p.sh) * (.35 + pw * 1.05); const y = clamp(ay, -3.3, 3.3) + gauss() * e, z = Math.max(.15, pw * 2.35 - .1 + gauss() * e * .6), t = 11 / sp; kick(p, (gx - b.x) / t, y / t, z / t + G * t / 2); M.off.clear(); M.pk = 1; M.shot = { t: p.t, p, d: 11 }; M.stats.shots[p.t] += M.shootout ? 0 : 1;
  const B = M.teams[1 - p.t], gk = B.P[0]; let s; if (B.human) { const iy = M.I[B.i] ? M.I[B.i].y : 0; s = Math.abs(iy) > .25 ? Math.sign(iy) : 0; } else s = rnd() < .52 * M.D.gk ? (Math.abs(y) < .8 ? 0 : Math.sign(y)) : pick([-1, 0, 1]); if (s) { gk.face = T.dir > 0 ? Math.PI : 0; dive(gk, s, rnd(4.2, 5.6), z); } }
function startShootout() { M.shootout = { n: 0, r: [[], []], idx: [0, 0] }; M.half = 5; M.teams[0].dir = 1; M.teams[1].dir = -1; soNext(); }
function soNext() {
  const S = M.shootout, ti = S.n % 2, A = M.teams[ti], B = M.teams[1 - ti]; M.inNet = 0; M.pk = 0; A.dir = 1; B.dir = -1; const ks = A.P.filter(p => !p.out && p.role !== 'GK').reverse(), tk = ks[S.idx[ti]++ % ks.length];
  for (const T of M.teams) T.P.forEach((p, i) => { p.act = null; p.stun = 0; p.vx = p.vy = p.dx = p.dy = 0; p.cool = 0; p.hold = 0; if (p.out) return; p.x = (T.i ? 3 : -13) + i * .95; p.y = -4 + (i % 2) * .6; p.face = 0; }); const og = A.P[0]; og.x = 44; og.y = -24;
  const gk = B.P[0]; gk.x = HL - .1; gk.y = 0; gk.face = Math.PI; tk.x = 39.5; tk.y = -.6; tk.face = 0; Object.assign(M.b, { x: 41.5, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }); M.owner = tk; M.dead = { type: 'pen', team: ti, taker: tk, x: 41.5, y: 0 }; M.poss = M.lastT = ti; setState('set'); if (A.human) A.ctrl = tk; if (B.human) B.ctrl = gk; M.soWait = 0;
}
function soResult(ok) { const S = M.shootout; if (M.soWait) return; S.r[S.n % 2].push(ok); M.soWait = 1.7; banner(ok ? 'ГОЛ!' : 'МИМО!', 1.3); if (!ok) snd('ooh'); }
function soDone() { const [a, b] = M.shootout.r, sa = a.filter(Boolean).length, sb = b.filter(Boolean).length, la = Math.max(0, 5 - a.length), lb = Math.max(0, 5 - b.length); if (a.length >= 5 && b.length >= 5) return a.length === b.length && sa !== sb; return sa > sb + lb || sb > sa + la; }

// ---------- главный шаг ----------
function step(I) { // I: [ввод команды 0, ввод команды 1]
  M.t += DT; M.st += DT; M.I = I; FX.step(DT); if (!M.owner && hyp(M.b.vx, M.b.vy) > 17 && M.state === 'play') FX.trail(M.b.x, M.b.y, M.b.z); M.excite = Math.max(0, M.excite - DT * .5); if (M.banner && (M.banner.a += DT) > M.banner.d) M.banner = null; if (M.card && (M.card.t -= DT) < 0) M.card = null; for (const c of M.conf) c.y += c.v * DT; if (M.state !== 'goal' && M.state !== 'over') M.conf.length = 0;
  const s = M.state;
  if (s === 'intro') { if (M.st > 4.5 || M.skip) { M.skip = 0; M.first = rnd() < .5 ? 0 : 1; kickoff(M.first); } return; }
  if (s === 'replay') { const R = M.rp; if (!M.rpPause) R.f += .32; if (M.skip || R.f >= R.d.length - 1) { M.skip = 0; M.rp = null; M.inNet = 0; kickoff(1 - M.scorer.t); } return; }
  if (s === 'half' || s === 'over') { if (s === 'over') { movePlayers(); } return; }
  if (s === 'set') {
    const D = M.dead, T = M.teams[D.team], tk = D.taker; for (const p of all()) { if (p !== tk) { p.dx = p.dy = 0; } }
    if (!M.shootout && D.type !== 'pen' && D.type !== 'kick' && D.type !== 'corner') { think(); tk.dx = tk.dy = 0; for (const p of M.teams[1 - D.team].P) { const q = hyp(p.x - D.x, p.y - D.y), R = D.type === 'throw' ? 3 : 9.2; if (q < R) { p.dx = (p.x - D.x) / (q || 1) * .5; p.dy = (p.y - D.y) / (q || 1) * .5; } } }
    if (T.human) human(T, I[T.i]); else if (M.st > (D.type === 'pen' ? 1.6 : 1.3)) aiSet(tk, D);
    if (M.state === 'set' && T.human && M.st > 9) aiSet(tk, D); if (M.state === 'set') { tk.vx = tk.vy = 0; } movePlayers(); ballStep(); record(); return;
  }
  if (s === 'goal') { const q = M.scorer.p, d = M.teams[M.scorer.t].dir; for (const p of all()) { p.dx = p.dy = 0; p.stun = 0; } if (!q.out) { go(q, d * 44, 27, 1); q.cheer = 1; let i = 0; for (const p of M.teams[M.scorer.t].P) if (p !== q && !p.out && p.role !== 'GK' && i++ < 5) { p.cheer = 1; go(p, d * 44 - 3 + i * 1.6, 25 + (i % 2) * 3, 1); } } movePlayers(); ballStep(); if (M.st < .7) record();
    if (M.st > 4.2 || (M.skip && M.st > .6)) { M.skip = 0; for (const p of all()) p.cheer = 0; if (M.rec.length > 30) { M.rp = { d: M.rec.slice(-190), f: 0 }; setState('replay'); } else { M.inNet = 0; kickoff(1 - M.scorer.t); } } return; }
  if (s === 'out') { for (const p of all()) { p.dx *= .9; p.dy *= .9; } movePlayers(); ballStep(); if (M.st > .85) setupDead(); return; }
  // play
  if (M.shootout) { for (const p of all()) p.dx = p.dy = 0; movePlayers(); ballStep(); record(); if (M.soWait > 0) { M.soWait -= DT; if (M.soWait <= 0) { M.shootout.n++; if (soDone()) finish(); else soNext(); } } else if (M.owner || M.state === 'out' || M.kickT > 1.6 || (M.kickT > .4 && (M.b.vx < 1 || M.b.x > HL + 1))) { soResult(false); } if (M.state === 'out') setState('play'); return; }
  M.clock += DT * 45 / M.o.len; M.stats.poss[M.poss] += DT;
  const lim = HB[M.half]; if (M.clock >= lim && !M.inj) M.inj = 1 + Math.floor(rnd(3));
  if (M.clock >= lim + M.inj && M.inj && Math.abs(M.b.x) < 34) { snd('whistle2'); if (M.half === 1 || M.half === 3 || (M.half === 2 && M.o.knockout && M.score[0] === M.score[1])) { setState('half'); } else if (M.o.knockout && M.score[0] === M.score[1]) { M.owner = null; banner('СЕРИЯ ПЕНАЛЬТИ', 2); startShootout(); } else finish(); return; }
  M.recvT = M.recv ? (M.recvT || 0) + DT : 0; if (M.recvT > 3.5) M.recv = null;
  autoCtrl(); think(); for (const T of M.teams) if (T.human) human(T, I[T.i]); if (M.state === 'play' || M.state === 'out') { movePlayers(); ballStep(); } record();
}
const nextHalf = () => ['', 'ВТОРОЙ ТАЙМ', 'ДОП. ВРЕМЯ', 'ВТОРОЙ ДОП.'][M.half];
function second() { M.clock = HB[M.half]; M.half++; M.inj = 0; for (const T of M.teams) { T.dir *= -1; for (const p of T.P) p.sta = Math.min(1, p.sta + .5); } kickoff(M.half % 2 ? M.first : 1 - M.first); }
function finish() { setState('over'); snd('whistle2'); const w = winner(); for (const p of all()) { p.dx = p.dy = 0; p.act = null; p.cheer = p.t === w ? 1 : 0; if (p.t === w) go(p, clamp(p.x, -20, 20) * .3, 0, 0, 8); } banner('МАТЧ ОКОНЧЕН', 2.4); }
function winner() { if (M.shootout) { const [a, b] = M.shootout.r.map(r => r.filter(Boolean).length); if (a !== b) return a > b ? 0 : 1; } return M.score[0] === M.score[1] ? -1 : M.score[0] > M.score[1] ? 0 : 1; }
function aiSet(p, D) {
  const T = M.teams[p.t], d = T.dir; if (D.type === 'pen') return penKick(p, rnd(.3, .8), pick([-2.7, 2.7, -2.4, 2.4, 0])); const g = hyp(d * HL - D.x, D.y);
  if (D.type === 'corner') { const x = d * rnd(41, 47), y = rnd(-4, 5); lobTo(p, x, y, .92); M.recv = T.P.filter(q => q !== p && !q.out).sort((a, b) => hyp(a.x - x, a.y - y) - hyp(b.x - x, b.y - y))[0]; if (T.human) T.ctrl = M.recv; return; }
  if ((D.type === 'free' || D.type === 'offside') && g < 28 && Math.abs(D.y) < 18) { const sp = 22, t = g / sp; const e = (1.5 - p.sh) * 2; const ty = pick([-2.8, 2.8]) + gauss() * e; kick(p, (d * HL - D.x) / t, (ty - D.y) / t, (rnd(1.4, 2.6) + gauss()) / t + G * t / 2); M.shot = { t: p.t, p, d: g }; M.stats.shots[p.t]++; M.excite = 1; return; }
  if (D.type === 'kick') { const q = T.P.filter(q => q.role !== 'GK' && !q.out && q !== p).slice(-1)[0]; groundTo(p, q.x, q.y, 3); M.recv = q; if (T.human) T.ctrl = q; return; }
  let best = null, bs = -99; for (const q of T.P) if (q !== p && !q.out && q.role !== 'GK') { const k = hyp(q.x - p.x, q.y - p.y); if (D.type === 'throw' && k > 22) continue; const s = passScore(p, q, q.x, q.y) + gauss() * 3 + (D.type === 'goal' && q.role === 'M' ? 5 : 0); if (s > bs) { bs = s; best = q; } }
  if (!best) best = { x: p.x + d * 8, y: p.y * .7 }; const k = hyp(best.x - p.x, best.y - p.y); D.type === 'throw' ? lobTo(p, best.x, best.y, .8, 'throw') : k > 22 ? lobTo(p, best.x, best.y) : groundTo(p, best.x, best.y); M.recv = best.t === undefined ? null : best; if (T.human && M.recv) T.ctrl = M.recv;
}
// ---------- кадр для отрисовки и повтора ----------
function animOf(p) {
  if (p.act) { const k = p.act.t / p.act.d, n = p.act.n; if (n === 'kick') return ['kick', Math.min(2, Math.floor(k * 3.2))]; if (n[0] === 'd' && n[1] === 'i') return [n, k < .3 ? 0 : k < .65 ? 1 : 2]; return [n, 0]; }
  if (p.stun > .5) return ['down', 0]; const v = hyp(p.vx, p.vy); if (p.cheer && v < 1) return ['arms', 0]; if (v > .8) return [p.cheer ? 'cheer' : 'run', ((Math.floor(p.ph) % 8) + 8) % 8];
  if (M.owner === p && M.state === 'set' && M.dead.type === 'throw') return ['throw', 0]; if (p.role === 'GK' && M.owner === p && p.hold) return ['hold', 0]; return ['stand', p.role === 'GK' && M.state !== 'intro' && Math.abs(M.b.x - p.x) < 26 ? 1 : 0];
}
function snapshot() { const b = M.b; return { b: [b.x, b.y, b.z, b.rot], P: all().map(p => { const a = animOf(p); return [p, p.x, p.y, a[0], a[1], p.face, p.act && a[0][0] === 'd' && a[0][1] === 'i' ? Math.sin(Math.min(1, p.act.t / p.act.d * 1.3) * Math.PI) * (p.dz - .5) * .6 : a[0] === 'head' ? .45 : 0]; }), c: [M.cam.x, M.cam.y] }; }
function record() { if (((M.rk = (M.rk || 0) + 1) & 1) === 0) { M.rec.push(snapshot()); if (M.rec.length > 200) M.rec.shift(); } }
