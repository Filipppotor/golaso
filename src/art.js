'use strict';
// ---------- проекция поля ----------
const PX = 14, PY = 7.6, PZ = 14, KP = 0.0046; // пиксели на метр и сила перспективы
const HL = 52.5, HW = 34, GW = 3.66, GH = 2.44;
const projX = (x, y) => x * PX * (1 + KP * y);
const projY = (y, z) => y * PY - (z || 0) * PZ;

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

// ---------- сборные (имена игроков вымышленные) ----------
// [код, название, атака, защита, скорость, техника, флаг, форма [майка, полосы|0, трусы, гетры], фамилии]
const TEAMS = [
  ['UZB', 'Узбекистан', 74, 74, 79, 73, ['h', '#1eb5e0', '#ffffff', '#1eb53a'], ['#f4f6f8', 0, '#f4f6f8', '#2a8fd8'], 'Каримов,Тошев,Рахимов,Юлдашев,Саидов,Азизов,Холиков,Норматов,Эргашев,Мирзаев,Турсунов'],
  ['ARG', 'Аргентина', 91, 84, 85, 91, ['h', '#74b8e8', '#ffffff', '#74b8e8', 'sun'], ['#f5f8fa', '#74b8e8', '#20242c', '#f5f8fa'], 'Молина,Феррейра,Кабрера,Вильяр,Паредо,Ольмедо,Риварола,Бенитес,Соса,Кинтана,Арреги'],
  ['BRA', 'Бразилия', 92, 82, 89, 92, ['bra'], ['#f7d21c', 0, '#2257b5', '#f4f6f8'], 'Перейра,Нунес,Баррос,Мората,Таварес,Диниз,Пиреш,Лустоза,Фариас,Кампело,Бразинья'],
  ['URU', 'Уругвай', 82, 84, 81, 81, ['uru'], ['#6db5e6', 0, '#1c2028', '#1c2028'], 'Ферро,Асеведо,Родас,Мендес,Гадеа,Пинтос,Вареа,Лемос,Силвера,Бруно,Оливера'],
  ['COL', 'Колумбия', 82, 79, 86, 83, ['h2', '#f8d020', '#2246a8', '#d22630'], ['#f8d020', 0, '#223a80', '#d22630'], 'Рестрепо,Кано,Осорио,Вальехо,Сапата,Марин,Лондоньо,Патиньо,Угарте,Мехия,Арболеда'],
  ['MEX', 'Мексика', 78, 77, 82, 80, ['v', '#1a7a4a', '#ffffff', '#ce2030'], ['#1a7a4a', 0, '#f4f6f8', '#ce2030'], 'Руис,Эрнандо,Кастро,Сальдивар,Мехорада,Рохас,Тревиньо,Пачеко,Гальвес,Солис,Вега'],
  ['USA', 'США', 76, 76, 85, 74, ['usa'], ['#f4f6f8', 0, '#20386e', '#c62a34'], 'Миллер,Дэвис,Уокер,Картер,Рид,Хейз,Брукс,Тёрнер,Коул,Грант,Мэдисон'],
  ['ENG', 'Англия', 87, 85, 85, 84, ['cross', '#ffffff', '#d2202e'], ['#d42434', 0, '#f4f6f8', '#d42434'], 'Хартли,Вуд,Эшби,Мэйсон,Тёрнбулл,Кроули,Пратт,Уэбб,Лоусон,Биллинг,Шеридан'],
  ['FRA', 'Франция', 90, 86, 91, 88, ['v', '#24409a', '#ffffff', '#e03040'], ['#24409a', 0, '#f4f6f8', '#e03040'], 'Дюваль,Лефевр,Моро,Бернар,Жирард,Фабр,Русель,Леклер,Гарнье,Мерсье,Делорм'],
  ['GER', 'Германия', 86, 85, 82, 87, ['h', '#1c1c1c', '#d8202a', '#f8cc18'], ['#f4f6f8', 0, '#1c2028', '#f4f6f8'], 'Вебер,Шульц,Кёлер,Бауэр,Рихтер,Вольф,Краузе,Фогель,Браун,Хартман,Лоренц'],
  ['ITA', 'Италия', 83, 88, 80, 86, ['v', '#1c9048', '#ffffff', '#d02c38'], ['#2462c0', 0, '#f4f6f8', '#2462c0'], 'Росси,Феррари,Галло,Конти,Мариани,Греко,Ломбарди,Моретти,Барбьери,Фонтана,Ринальди'],
  ['ESP', 'Испания', 89, 85, 86, 93, ['h2b', '#c8202c', '#f8c81c', '#c8202c'], ['#cc2230', 0, '#22386e', '#22386e'], 'Кампос,Ортега,Дельгадо,Ибарра,Морено,Наварро,Серрано,Молинер,Крус,Эррера,Пардо'],
  ['POR', 'Португалия', 89, 83, 86, 89, ['por'], ['#b8202e', 0, '#1c7044', '#b8202e'], 'Соарес,Алмейда,Пинту,Морейра,Тейшейра,Карвалью,Лопес,Магальяйнс,Коррейя,Машаду,Рибейру'],
  ['NED', 'Нидерланды', 86, 85, 85, 87, ['h', '#c02434', '#ffffff', '#24489c'], ['#f47a1c', 0, '#f4f6f8', '#f47a1c'], 'Де Вит,Янсен,Баккер,Виссер,Смит,Мейер,Де Бур,Мюлдер,Бос,Ван Дам,Схаутен'],
  ['BEL', 'Бельгия', 84, 80, 83, 86, ['v', '#1c1c1c', '#f8d030', '#e02c38'], ['#d02430', 0, '#1c2028', '#f0c828'], 'Петерс,Янссенс,Маес,Виллемс,Клас,Гооссенс,Ваутерс,Дюбуа,Ламбер,Дюпон,Симон'],
  ['CRO', 'Хорватия', 81, 83, 78, 87, ['h', '#e02430', '#ffffff', '#24409a'], ['#f4f6f8', '#e02430', '#f4f6f8', '#24509c'], 'Хорват,Бабич,Марич,Юрич,Новак,Ковач,Кнежевич,Вукович,Маркович,Петрович,Матич'],
  ['POL', 'Польша', 80, 77, 80, 77, ['p2', '#ffffff', '#d8203a'], ['#f4f6f8', 0, '#d0243a', '#f4f6f8'], 'Новак,Ковальски,Вишневски,Войчик,Каминьски,Зелиньский,Шиманьский,Возняк,Мазур,Кравчик,Дуда'],
  ['SUI', 'Швейцария', 78, 82, 79, 80, ['plus', '#d82430', '#ffffff'], ['#d02834', 0, '#f4f6f8', '#d02834'], 'Мюллер,Майер,Шмид,Келлер,Губер,Штайнер,Фишер,Гербер,Бруннер,Бауман,Фрай'],
  ['SWE', 'Швеция', 81, 78, 81, 79, ['nord', '#1c60a8', '#f8cc18'], ['#f8d024', 0, '#205cac', '#f8d024'], 'Андерссон,Юханссон,Нильссон,Эрикссон,Ларссон,Ольссон,Перссон,Линдберг,Густафссон,Линд,Берг'],
  ['DEN', 'Дания', 80, 82, 80, 82, ['nord', '#c82438', '#ffffff'], ['#c82438', 0, '#f4f6f8', '#c82438'], 'Нильсен,Йенсен,Хансен,Педерсен,Кристенсен,Ларсен,Сёренсен,Расмуссен,Петерсен,Мадсен,Мёллер'],
  ['TUR', 'Турция', 81, 78, 83, 82, ['moon', '#d8202c', '#ffffff'], ['#d42430', 0, '#d42430', '#d42430'], 'Йылмаз,Кая,Демир,Челик,Шахин,Йылдыз,Айдын,Оздемир,Арслан,Доган,Кылыч'],
  ['MAR', 'Марокко', 81, 84, 86, 82, ['star', '#c0242c', '#187040'], ['#bc2430', 0, '#187044', '#bc2430'], 'Алауи,Бенали,Идрисси,Тази,Фасси,Чраиби,Амрани,Беннани,Зерхуни,Лахлу,Сбаи'],
  ['NGA', 'Нигерия', 82, 76, 90, 77, ['v', '#188848', '#ffffff', '#188848'], ['#1c9050', 0, '#f4f6f8', '#1c9050'], 'Окафор,Адеми,Эзе,Нванкво,Окоро,Ибе,Чуквуди,Балогун,Аденийи,Обиора,Мохаммед'],
  ['JPN', 'Япония', 80, 79, 87, 85, ['disc', '#ffffff', '#c82038'], ['#243c98', 0, '#f4f6f8', '#243c98'], 'Сато,Судзуки,Такахаси,Танака,Ватанабэ,Ито,Ямамото,Накамура,Кобаяси,Като,Ёсида'],
].map(([code, name, at, df, sp, te, flag, kit, pl]) => ({ code, name, at, df, sp, te, flag, kit, pl: pl.split(','), ovr: Math.round((at + df + sp + te) / 4) }));

const flagCache = {};
function flagImg(team, w = 16, h = 11) {
  const key = team.code + w; if (flagCache[key]) return flagCache[key];
  const c = mk(w, h), g = c.getContext('2d'), f = team.flag, R = (col, x, y, a, b) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(a), Math.round(b)); };
  const disc = (col, x, y, r) => { g.fillStyle = col; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((i + .5 - x) ** 2 + (j + .5 - y) ** 2 < r * r) g.fillRect(i, j, 1, 1); };
  const [t, a, b, d] = f, th = h / 3, tw = w / 3;
  if (t === 'h') { R(a, 0, 0, w, h); R(b, 0, th, w, th + .4); R(d, 0, h - Math.round(th), w, th); if (f[4]) disc('#e8a820', w / 2, h / 2, h * .14); }
  else if (t === 'v') { R(a, 0, 0, w, h); R(b, tw, 0, w, h); R(d, 2 * tw, 0, w, h); }
  else if (t === 'h2') { R(a, 0, 0, w, h); R(b, 0, h / 2, w, h); R(d, 0, h * .75, w, h); }
  else if (t === 'h2b') { R(a, 0, 0, w, h); R(b, 0, h * .25, w, h * .5); }
  else if (t === 'p2') { R(a, 0, 0, w, h); R(b, 0, h / 2, w, h); }
  else if (t === 'cross') { R(a, 0, 0, w, h); R(b, w / 2 - w * .08, 0, w * .17, h); R(b, 0, h / 2 - h * .1, w, h * .2); }
  else if (t === 'nord') { R(a, 0, 0, w, h); R(b, w * .3, 0, w * .15, h); R(b, 0, h / 2 - h * .1, w, h * .2); }
  else if (t === 'plus') { R(a, 0, 0, w, h); R(b, w / 2 - 1.2 * w / 16, h * .2, w * .16, h * .62); R(b, w * .32, h / 2 - h * .1, w * .38, h * .2); }
  else if (t === 'disc') { R(a, 0, 0, w, h); disc(b, w / 2, h / 2, h * .32); }
  else if (t === 'star') { R(a, 0, 0, w, h); disc(b, w / 2, h / 2, h * .26); disc(a, w / 2, h / 2, h * .12); }
  else if (t === 'moon') { R(a, 0, 0, w, h); disc(b, w * .42, h / 2, h * .32); disc(a, w * .48, h / 2, h * .25); disc(b, w * .68, h / 2, h * .1); }
  else if (t === 'por') { R('#187040', 0, 0, w, h); R('#d02430', w * .4, 0, w, h); disc('#f4cc28', w * .4, h / 2, h * .24); disc('#d02430', w * .4, h / 2, h * .11); }
  else if (t === 'bra') { R('#189848', 0, 0, w, h); g.fillStyle = '#f8d820'; for (let j = 0; j < h; j++) { const k = 1 - Math.abs((j + .5) - h / 2) / (h * .42); if (k > 0) g.fillRect(Math.round(w / 2 - k * w * .42), j, Math.round(k * w * .84), 1); } disc('#24409a', w / 2, h / 2, h * .22); }
  else if (t === 'uru') { for (let j = 0; j < h; j++) R(Math.floor(j / (h / 9)) % 2 ? '#3c78c0' : '#fff', 0, j, w, 1); R('#fff', 0, 0, w * .4, h * .55); disc('#f0b420', w * .2, h * .27, h * .19); }
  else if (t === 'usa') { for (let j = 0; j < h; j++) R(j % 2 ? '#fff' : '#c82c3c', 0, j, w, 1); R('#24407c', 0, 0, w * .45, h * .55); g.fillStyle = '#fff'; for (let i = 1; i < w * .42; i += 2) for (let j = 1; j < h * .5; j += 2) g.fillRect(i, j, 1, 1); }
  return flagCache[key] = c;
}

// ---------- игрок: маленький 3D-скелет, который растеризуется в пиксель-арт ----------
const SKINS = ['#f0bc92', '#d89a68', '#a06a40', '#6a4228'], HAIRS = ['#2a1c14', '#5a3418', '#c89038', '#141212'];
const V = (f, r, z) => [f, r, z];
function limb(hip, th, kn, L1 = .45, L2 = .45) { // угол бедра и сгиб колена
  const k = V(hip[0] + Math.sin(th) * L1, hip[1], hip[2] - Math.cos(th) * L1), a = th - kn;
  const an = V(k[0] + Math.sin(a) * L2, k[1], k[2] - Math.cos(a) * L2);
  return [hip, k, an, V(an[0] + Math.cos(a) * .17, an[1], an[2] + Math.sin(a) * .12 - .02)];
}
function pose(n, fr) {
  const P = {}, ph = fr / 8 * Math.PI * 2;
  let pel = V(0, 0, .92), neck = V(.06, 0, 1.45), la, ra, ll, rl, hd = V(.1, 0, 1.7);
  const hipL = () => V(pel[0], -.1, pel[2]), hipR = () => V(pel[0], .1, pel[2]);
  const arm = (s, sw, up = 0) => { const sh = V(neck[0], s * .22, neck[2] - .07);
    const el = V(sh[0] + Math.sin(sw) * .26, sh[1] + s * .1, sh[2] - Math.cos(sw) * .26);
    return [sh, el, V(el[0] + .2 * Math.cos(sw * .5), el[1] - s * .02, el[2] + .08 + up)]; };
  const sleeve = (s, e, h) => [V(neck[0], s * .22, neck[2] - .07), e, h];
  if (n === 'run' || n === 'cheer') {
    const b = Math.abs(Math.sin(ph)) * .05; pel = V(0, 0, .9 + b); neck = V(.13, 0, 1.42 + b); hd = V(.2, 0, 1.67 + b);
    const leg = (h, q) => limb(h, .22 + .82 * Math.sin(q), .25 + 1.15 * Math.max(0, Math.cos(q)));
    ll = leg(hipL(), ph); rl = leg(hipR(), ph + Math.PI);
    if (n === 'run') { la = arm(-1, -.95 * Math.sin(ph)); ra = arm(1, .95 * Math.sin(ph)); }
    else { la = sleeve(-1, V(.1, -.42, 1.6 + b), V(.1, -.46, 1.95 + b)); ra = sleeve(1, V(.1, .42, 1.6 + b), V(.1, .46, 1.95 + b)); }
  } else if (n === 'kick') {
    const a = [[-.8, 1.2], [.35, .25], [1.15, .1]][fr]; ll = limb(hipL(), .05, .25); rl = limb(hipR(), a[0], a[1]);
    neck = V(fr === 2 ? -.08 : .12, 0, 1.43); hd = V(neck[0] + .06, 0, 1.68);
    la = sleeve(-1, V(.18, -.42, 1.35), V(.3, -.6, 1.42)); ra = sleeve(1, V(-.2, .4, 1.25), V(-.35, .52, 1.2));
  } else if (n === 'slide') {
    pel = V(0, 0, .22); neck = V(-.42, 0, .52); hd = V(-.46, 0, .76);
    ll = [hipL(), V(.42, -.1, .24), V(.85, -.08, .12), V(.95, -.08, .26)]; rl = [hipR(), V(.3, .2, .34), V(-.05, .28, .12), V(.05, .32, .08)];
    la = sleeve(-1, V(-.62, -.38, .3), V(-.7, -.46, .08)); ra = sleeve(1, V(-.3, .45, .55), V(-.15, .6, .7));
  } else if (n === 'down') {
    pel = V(0, 0, .16); neck = V(.5, 0, .2); hd = V(.74, 0, .22);
    ll = [hipL(), V(-.4, -.16, .2), V(-.8, -.12, .12), V(-.94, -.12, .1)]; rl = [hipR(), V(-.36, .22, .3), V(-.7, .2, .12), V(-.84, .2, .1)];
    la = sleeve(-1, V(.6, -.4, .1), V(.8, -.46, .08)); ra = sleeve(1, V(.6, .4, .1), V(.8, .44, .08));
  } else if (n === 'diveL' || n === 'diveR') {
    const s = n === 'diveR' ? 1 : -1, z = [.75, .95, .3][fr], l = [.35, .1, 0][fr];
    pel = V(0, 0, z); neck = V(0, s * .5, z + l * .8); hd = V(.02, s * .74, z + l + .02);
    ll = [V(0, 0, z), V(.1, -s * .4, z - l * .5), V(0, -s * .82, z - l), V(.1, -s * .9, z - l)]; rl = [V(0, 0, z - .08), V(.2, -s * .3, z - .12 - l * .6), V(0, -s * .62, z - .1 - l), V(.12, -s * .7, z - .1 - l)];
    la = [V(0, s * .5, z + l * .8), V(.05, s * .85, z + l + .06), V(.08, s * 1.15, z + l + .08)]; ra = [V(.06, s * .48, z + l * .7), V(.12, s * .82, z + l - .04), V(.12, s * 1.12, z + l)];
  } else if (n === 'head') {
    pel = V(0, 0, 1.0); neck = V(.12, 0, 1.52); hd = V(.24, 0, 1.75); ll = limb(hipL(), -.1, .6); rl = limb(hipR(), .1, .9);
    la = sleeve(-1, V(.1, -.46, 1.45), V(.2, -.6, 1.6)); ra = sleeve(1, V(.1, .46, 1.45), V(.2, .6, 1.6));
  } else if (n === 'throw' || n === 'arms') {
    ll = limb(hipL(), .1, .1); rl = limb(hipR(), -.1, .1);
    la = sleeve(-1, V(.02, -.26, 1.7), V(.05, -.12, 1.98)); ra = sleeve(1, V(.02, .26, 1.7), V(.05, .12, 1.98));
    if (n === 'arms') { la[2] = V(.05, -.42, 1.98); ra[2] = V(.05, .42, 1.98); }
  } else if (n === 'hold') {
    ll = limb(hipL(), .1, .15); rl = limb(hipR(), -.1, .1); la = sleeve(-1, V(.15, -.27, 1.15), V(.36, -.1, 1.2)); ra = sleeve(1, V(.15, .27, 1.15), V(.36, .1, 1.2));
  } else { // стойка; fr=1 — вратарь наготове
    if (fr) { pel = V(-.05, 0, .8); neck = V(.12, 0, 1.3); hd = V(.2, 0, 1.55); }
    ll = limb(hipL(), fr ? .5 : .06, fr ? .9 : .1); rl = limb(hipR(), fr ? .5 : -.06, fr ? .9 : .06);
    la = fr ? sleeve(-1, V(.15, -.42, 1.05), V(.35, -.5, 1.1)) : arm(-1, -.05, -.3); ra = fr ? sleeve(1, V(.15, .42, 1.05), V(.35, .5, 1.1)) : arm(1, .05, -.3);
  }
  return { pel, neck, hd, la, ra, ll, rl };
}
function raster(ps, ang, kit, look, S, size) {
  const W = size, ox = W / 2, oy = W * .8, buf = new Float32Array(W * W).fill(-99), im = new ImageData(W, W), D = im.data;
  const ca = Math.cos(ang), sa = Math.sin(ang), pt = v => { const x = v[0] * ca - v[1] * sa, y = v[0] * sa + v[1] * ca; return [ox + x * S, oy + y * S * .5 - v[2] * S * .9, y * .87 + v[2] * .5]; };
  const cap = (a, b, r, col, fx) => { a = pt(a); b = pt(b); const R = Math.max(r * S, .72), dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1e-6;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - R)); y <= Math.min(W - 1, Math.max(a[1], b[1]) + R); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0]) - R)); x <= Math.min(W - 1, Math.max(a[0], b[0]) + R); x++) {
      const px = x + .5, py = y + .5, t = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / L, 0, 1), nx = (px - a[0] - dx * t) / R, ny = (py - a[1] - dy * t) / R, q = nx * nx + ny * ny; if (q > 1) continue;
      const nz = Math.sqrt(1 - q), z = a[2] + (b[2] - a[2]) * t + nz * r, i = y * W + x; if (z < buf[i]) continue; buf[i] = z;
      let c = fx ? fx(nx, ny, nz, t, col) : col; const l = -nx * .5 - ny * .62 + nz * .55, m = l > .72 ? 1.14 : l > .12 ? 1 : l > -.3 ? .8 : .62;
      D[i * 4] = Math.min(255, c[0] * m); D[i * 4 + 1] = Math.min(255, c[1] * m); D[i * 4 + 2] = Math.min(255, c[2] * m); D[i * 4 + 3] = 255; } };
  const mid = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const sh = hex(kit[0]), st = kit[1] ? hex(kit[1]) : null, tr = hex(kit[2]), so = hex(kit[3]), sk = hex(SKINS[look.s]), ha = hex(HAIRS[look.h]), bo = [28, 28, 34], gl = kit[4] ? hex(kit[4]) : sk;
  for (const l of [ps.ll, ps.rl]) { cap(l[2], l[3], .065, bo); cap(l[1], l[2], .078, so); cap(l[0], l[1], .09, sk); cap(l[0], mid(l[0], l[1], .55), .135, tr); }
  const strip = st ? (nx, ny, nz, t, c) => Math.floor((nx + 1) * 2.5) % 2 ? st : c : null;
  cap(ps.pel, ps.pel, .16, tr); cap(mid(ps.pel, ps.neck, .14), mid(ps.pel, ps.neck, .86), .18, sh, strip); cap(ps.la[0], ps.ra[0], .1, sh);
  for (const a of [ps.la, ps.ra]) { cap(a[1], a[2], .058, sk); cap(a[0], a[1], .06, sk); cap(a[0], mid(a[0], a[1], .7), .085, st || sh); cap(a[2], a[2], .07, gl); }
  cap(ps.neck, ps.hd, .07, sk);
  cap(ps.hd, ps.hd, .165, sk, (nx, ny, nz) => { const up = -ny * .87 + nz * .5, y = nz * .87 + ny * .5, f = nx * ca + y * sa; return look.b ? (up > .5 && f < -.2 ? ha : sk) : (up > .66 || f < -.05 || (look.l && f < .25 && up < .3)) ? ha : sk; });
  if (look.l) cap(mid(ps.hd, ps.neck, .1), mid(ps.hd, ps.neck, .75), .09, ha, null);
  // тёмный контур
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (buf[i] > -99) continue; if ((x && buf[i - 1] > -99) || (x < W - 1 && buf[i + 1] > -99) || (y && buf[i - W] > -99) || (y < W - 1 && buf[i + W] > -99)) { D[i * 4] = 14; D[i * 4 + 1] = 26; D[i * 4 + 2] = 14; D[i * 4 + 3] = S > 40 ? 255 : 120; } }
  const c = mk(W, W); c.getContext('2d').putImageData(im, 0, 0); return c;
}
let sprites = new Map();
function sprite(n, fr, face, kit, look) {
  const d = ((Math.round(face / (Math.PI / 8)) % 16) + 16) % 16, key = n + fr + '|' + d + '|' + kit.id + look.id;
  let s = sprites.get(key); if (!s) sprites.set(key, s = raster(pose(n, fr), d * Math.PI / 8, kit, look, 15, 48)); return s;
}

// ---------- стадион ----------
const FLDX = 1100, FTOP = 640, FBOT = 360; // начало координат картинки поля
const ADS = [['ГОЛАСО!', '#ff4b3e', '#ffffff'], ['ПИКСЕЛЬ', '#143c8c', '#ffe14a'], ['ТАШКЕНТ', '#f4f1e2', '#0f6b46'], ['ЧАЙ №95', '#0f6b46', '#f4f1e2'], ['320x240', '#1b1d24', '#6fe08a']];
let field = null;
function buildField(weather, c1, c2) {
  const W = FLDX * 2, H = FTOP + FBOT, cv = mk(W, H), g = cv.getContext('2d'), im = g.createImageData(W, H), D = im.data;
  const pal = { sun: [[132, 160, 48], [112, 142, 40]], rain: [[92, 134, 62], [78, 118, 54]], night: [[74, 136, 66], [58, 118, 58]], snow: [[222, 230, 234], [206, 217, 224]] }[weather];
  const topY = -HW * PY;
  for (let sy = 0; sy < H; sy++) { const y = (sy - FTOP) / PY, s = 1 + KP * y;
    for (let sx = 0; sx < W; sx++) { const x = (sx - FLDX) / PX / s, i = (sy * W + sx) * 4; let c;
      const ax = Math.abs(x), ay = Math.abs(y);
      if (ax < HL + 4 && y > -HW - 2.2 && y < HW + 2.6) {
        c = pal[Math.floor((x + 105) / 5.25) & 1]; const n = ((sx * 7919 ^ sy * 104729 ^ (sx * sy)) & 15) - 7, n2 = Math.sin(sx * .13 + Math.sin(sy * .21) * 2) * 3; let m = n * .9 + n2;
        const wear = Math.min(Math.hypot(x, y) / 4.5, Math.hypot(ax - 41.5, y) / 2.5, Math.hypot(ax - 50, y * .8) / 4); if (wear < 1 && weather !== 'snow' && Math.random() > .35 + wear * .65) c = [142, 118, 56];
        D[i] = c[0] + m; D[i + 1] = c[1] + m; D[i + 2] = c[2] + m * .6;
      } else if (weather === 'snow') { const n = Math.random() * 12; D[i] = 196 + n; D[i + 1] = 200 + n; D[i + 2] = 208 + n; } else { const n = Math.random() * 10; const b = weather === 'night' ? .72 : 1; D[i] = (150 + n) * b; D[i + 1] = (92 + n) * b; D[i + 2] = (72 + n) * b; }
      D[i + 3] = 255; } }
  g.putImageData(im, 0, 0);
  // разметка
  g.fillStyle = weather === 'snow' ? '#c8402c' : weather === 'night' ? '#eef6ea' : '#f3f0c8';
  const dot = (x, y) => g.fillRect(Math.round(FLDX + projX(x, y)), Math.round(FTOP + y * PY), 1, 1);
  const ln = (x1, y1, x2, y2) => { const n = Math.ceil(Math.max(Math.abs(x2 - x1) * PX * 1.2, Math.abs(y2 - y1) * PY) * 1.3); for (let i = 0; i <= n; i++) { const t = i / n, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t; dot(x, y); if (x1 === x2) dot(x + .06, y); } };
  const arc = (cx, cy, r, a, b) => { for (let i = 0; i <= 700; i++) { const t = a + (b - a) * i / 700; dot(cx + Math.cos(t) * r, cy + Math.sin(t) * r); } };
  ln(-HL, -HW, HL, -HW); ln(-HL, HW, HL, HW); ln(0, -HW, 0, HW); arc(0, 0, 9.15, 0, 6.2832); g.fillRect(FLDX - 1, FTOP - 1, 3, 2);
  for (const s of [-1, 1]) { ln(s * HL, -HW, s * HL, HW); ln(s * 36, -20.15, s * 36, 20.15); ln(s * 36, -20.15, s * HL, -20.15); ln(s * 36, 20.15, s * HL, 20.15); ln(s * 47, -9.15, s * 47, 9.15); ln(s * 47, -9.15, s * HL, -9.15); ln(s * 47, 9.15, s * HL, 9.15);
    const a = Math.acos(5.5 / 9.15); s > 0 ? arc(41.5, 0, 9.15, Math.PI - a, Math.PI + a) : arc(-41.5, 0, 9.15, -a, a); g.fillRect(Math.round(FLDX + projX(s * 41.5, 0)) - 1, FTOP - 1, 2, 2);
    for (const q of [-1, 1]) arc(s * HL, q * HW, 1, s > 0 ? (q > 0 ? Math.PI : Math.PI / 2) : (q > 0 ? -Math.PI / 2 : 0), s > 0 ? (q > 0 ? Math.PI * 1.5 : Math.PI) : (q > 0 ? 0 : Math.PI / 2)); }
  // 3D-арена: тень (только солнце) и трибуны
  if (weather === 'sun') g.drawImage(ARENA.shadow, 0, 0); { const t = mk(W, H), q = t.getContext('2d'); q.drawImage(ARENA.base, 0, 0); if (weather !== 'sun') { q.globalCompositeOperation = 'source-atop'; q.fillStyle = weather === 'night' ? 'rgba(10,16,48,.45)' : 'rgba(30,40,50,.3)'; q.fillRect(0, 0, W, H); } g.drawImage(t, 0, 0); }
  // щиты сверху и снизу
  const board = (x, y, w, h, k) => { const a = ADS[((k % 5) + 5) % 5]; g.fillStyle = '#0c0e12'; g.fillRect(x, y - 1, w, h + 3); g.fillStyle = a[1]; g.fillRect(x + 1, y, w - 2, h); const t = textImg(a[0], 12, a[2]); g.drawImage(t, Math.round(x + (w - t.width) / 2), Math.round(y + (h - 8) / 2)); };
  const bt = FTOP + topY - 37; for (let k = -11; k < 11; k++) board(FLDX + k * 92, bt, 92, 16, k + 55);
  for (let k = -11; k < 11; k++) board(FLDX + k * 92, FTOP + HW * PY + 26, 92, 16, k + 57);
  // боковые щиты
  for (const s of [-1, 1]) for (let i = 0; i < 620; i++) { const y = -HW - 1 + i / 620 * (2 * HW + 3), x = s * (HL + 5.6), X = FLDX + projX(x, y), Y = FTOP + y * PY, a = ADS[Math.floor(i / 104) % 5]; g.fillStyle = i % 104 < 3 ? '#0c0e12' : (i % 104 > 40 && i % 104 < 64) ? a[2] : a[1]; g.fillRect(Math.round(X), Math.round(Y - 15), 9, 15); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(Math.round(X + (s > 0 ? 0 : 7)), Math.round(Y - 15), 2, 15); }
  // фотографы и стюарды
  const st = { id: 'st', 0: '#e8e12c', 1: 0, 2: '#20242c', 3: '#20242c' }, ph = { id: 'ph', 0: '#3a8a86', 1: 0, 2: '#39455e', 3: '#39455e' };
  for (let k = -9; k <= 9; k++) { const lk = { id: 'c' + k, s: Math.abs(k) % 4, h: Math.abs(k * 3) % 4, b: 0, l: 0 }; g.drawImage(sprite('stand', 0, Math.PI / 2, k % 3 ? ph : st, lk), Math.round(FLDX + k * 97 + 20) - 24, Math.round(bt - 10) - 38); }
  for (const s of [-1, 1]) for (let k = 0; k < 9; k++) { const y = -30 + k * 7.4; if (Math.abs(y) < 4) continue; const lk = { id: 'c' + k, s: k % 4, h: (k * 3) % 4, b: 0, l: 0 }; g.drawImage(sprite('stand', k % 2, s > 0 ? Math.PI : 0, k % 3 ? ph : st, lk), Math.round(FLDX + projX(s * (HL + 8.2), y)) - 24, Math.round(FTOP + y * PY) - 38); }
  // болельщики сидят на рядах 3D-трибун; два кадра, сверху крыша и мачты
  const stand = [0, 1].map(fr => { const c = mk(W, H), q = c.getContext('2d'), F = ARENA.far, S = ARENA.side; let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const fan = (x, y, z, homeP, skip) => { const home = R() < homeP, u = R(), up = R() < .5 ? fr : 1 - fr, v = R(), w = R(); if (skip || u < .08) return; const X0 = Math.round(FLDX + projX(x, y)) - 3, Y0 = Math.round(FTOP + projY(y, z)) - 10 - up * 2, sk = SKINS[Math.floor(w * 3.99)];
      q.fillStyle = v < .16 ? pick2(['#f4f1e2', '#2c3a5c', '#8a8f98', '#e0b040'], w) : home ? c1 : c2; q.fillRect(X0, Y0 + 4, 6, 6); q.fillStyle = 'rgba(0,0,0,.28)'; q.fillRect(X0 + 4, Y0 + 4, 2, 6); q.fillStyle = sk; q.fillRect(X0 + 1, Y0, 4, 4); q.fillStyle = HAIRS[Math.floor(u * 3.99)]; q.fillRect(X0 + 1, Y0 - 1, 4, 2); if (v > .8 && up) { q.fillStyle = sk; q.fillRect(X0 - 1, Y0 - 2, 1, 6); q.fillRect(X0 + 6, Y0 - 2, 1, 6); } };
    for (let k = F.rows - 1; k >= 0; k--) for (let x = -F.x + 1; x < F.x - .5; x += .62) fan(x, F.y - .3 + F.dy * k, F.z + F.dz * k, x < 0 ? .88 : .12, F.aisles.some(a => Math.abs(x - a) < 1.2) || (k < 5 && Math.abs(x) < F.hole));
    for (const s of [-1, 1]) for (let y = -S.y + .8; y < S.y; y += 1.15) for (let k = S.rows - 1; k >= 0; k--) fan(s * (S.x + .4 + S.dx * k), y, S.z + S.dz * k, s < 0 ? .95 : .05, S.aisles.some(a => Math.abs(y - a) < 1.3));
    for (let k = 0; k < 12; k++) { const x = FLDX - 740 + k * 118 + fr * 2, y = FTOP - 372 - (k * 37) % 60, col = k < 6 ? c1 : c2; q.fillStyle = '#d8d8d0'; q.fillRect(x - 1, y, 1, 30); for (let i = 0; i < 30; i++) { q.fillStyle = Math.floor(i / 10) % 2 ? '#f4f1e2' : col; q.fillRect(x + i, y + Math.round(Math.sin(i * .3 + fr * 2) * 2), 1, 17); } }
    q.drawImage(ARENA.top, 0, 0); if (weather !== 'sun') { q.globalCompositeOperation = 'source-atop'; q.fillStyle = weather === 'night' ? 'rgba(10,16,48,.38)' : 'rgba(30,40,50,.28)'; q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'source-over'; }
    if (weather === 'night') for (const s of [-1, 1]) { const x = FLDX + projX(s * 63.5, -39.5), y = FTOP - 39.5 * PY - 18 * PZ; for (const r of [70, 48, 30]) { q.fillStyle = 'rgba(255,250,215,.07)'; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); } q.fillStyle = '#fffbe0'; for (let i = 0; i < 15; i++) q.fillRect(Math.round(x - 32 + (i % 5) * 14), Math.round(y - 14 + Math.floor(i / 5) * 12), 9, 8); }
    return c; });
  field = { cv, stand, weather };
}
const pick2 = (a, r) => a[Math.floor(r * a.length) % a.length];

// ---------- текст: шрифт с порогом альфы, чтобы пиксели были чёткими ----------
const txt = new Map();
function textImg(s, size, col, font) {
  const key = s + size + col + (font || ''); let c = txt.get(key); if (c) return c;
  if (txt.size > 900) txt.clear();
  const f = `${size = size < 14 ? 8 : size < 24 ? 16 : size < 40 ? 24 : 32}px "Press Start 2P"`, m = mk(1, 1).getContext('2d'); m.font = f; const w = Math.max(1, Math.ceil(m.measureText(s).width) + 1);
  c = mk(w, size + (size >> 2)); const g = c.getContext('2d', { willReadFrequently: true }); g.font = f; g.fillStyle = col; g.textBaseline = 'alphabetic'; g.fillText(s.replace(/Й/g, 'И'), 0, size); const u = size / 8; for (let i = 0; i < s.length; i++) if (s[i] === 'Й') g.fillRect((i * 8 + 2) * u, 0, 3 * u, u);
  const im = g.getImageData(0, 0, c.width, c.height), D = im.data; const [r, gg, b] = hex(col); for (let i = 0; i < D.length; i += 4) { const on = D[i + 3] > 110; D[i] = r; D[i + 1] = gg; D[i + 2] = b; D[i + 3] = on ? 255 : 0; } g.putImageData(im, 0, 0); txt.set(key, c); return c;
}
