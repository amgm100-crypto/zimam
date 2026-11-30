// زِمام: يحدد أي إشعارات مستحقة لمستخدم في دقيقة معينة. بدون أي اتصال خارجي، عشان ينختبر بسهولة.
const CITIES = { unaizah:[26.0843,43.9935,"عنيزة"], riyadh:[24.7136,46.6753,"الرياض"], buraydah:[26.326,43.975,"بريدة"], rass:[25.8694,43.4973,"الرس"],
  makkah:[21.3891,39.8579,"مكة المكرمة"], madinah:[24.4672,39.6111,"المدينة المنورة"], jeddah:[21.4858,39.1925,"جدة"], taif:[21.2703,40.4158,"الطائف"],
  dammam:[26.4207,50.0888,"الدمام"], khobar:[26.2172,50.1971,"الخبر"], jubail:[27.0174,49.6225,"الجبيل"], ahsa:[25.38,49.588,"الأحساء"],
  hail:[27.5114,41.7208,"حائل"], tabuk:[28.3835,36.5662,"تبوك"], abha:[18.2164,42.5053,"أبها"], khamis:[18.3,42.7333,"خميس مشيط"],
  jazan:[16.8892,42.5511,"جازان"], najran:[17.4917,44.1322,"نجران"], baha:[20.0129,41.4677,"الباحة"], sakaka:[29.9697,40.2064,"سكاكا"],
  arar:[30.9753,41.0381,"عرعر"], yanbu:[24.089,38.0618,"ينبع"], kharj:[24.15,47.3,"الخرج"], majmaah:[25.9047,45.345,"المجمعة"],
  hafar:[28.4342,45.9636,"حفر الباطن"], qurayyat:[31.3317,37.3428,"القريات"] };
const PRAYERS = [["fajr","الفجر"],["dhuhr","الظهر"],["asr","العصر"],["maghrib","المغرب"],["isha","العشاء"]];
const pad = (n) => String(n).padStart(2, "0");
const validTime = (x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(x || ""));
const isISO = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || ""));
const toMin = (t) => { const a = t.split(":").map(Number); return a[0] * 60 + a[1]; };
const fmtT = (t) => { const a = t.split(":").map(Number); return (a[0] % 12 || 12) + ":" + pad(a[1]) + " " + (a[0] < 12 ? "ص" : "م"); };
const fmtN = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
const isoUTC = (d) => d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
const addDaysISO = (x, n) => { const a = x.split("-").map(Number); return isoUTC(new Date(Date.UTC(a[0], a[1] - 1, a[2] + n))); };
const count = (n) => (n === 1 ? "مهمة وحدة" : n === 2 ? "مهمتين" : n + " مهام");
const lastDayOf = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

export function location(g) {
  if (g && g.city === "gps" && isFinite(g.lat) && isFinite(g.lng)) return { lat: +g.lat, lng: +g.lng, tz: isFinite(g.tz) ? +g.tz : 3, n: "موقعك" };
  const c = CITIES[g && g.city] || CITIES.riyadh; return { lat: c[0], lng: c[1], tz: 3, n: c[2] };
}
function isRamadan(x) { try { const a = x.split("-").map(Number);
  return new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { month: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(a[0], a[1] - 1, a[2], 12))).replace(/\D/g, "") === "9"; } catch (e) { return false; } }
export function prayerTimes(x, L) {
  const R = Math.PI / 180, dsin = (v) => Math.sin(v * R), dcos = (v) => Math.cos(v * R), dtan = (v) => Math.tan(v * R),
    dasin = (v) => Math.asin(v) / R, dacos = (v) => Math.acos(Math.max(-1, Math.min(1, v))) / R, datan2 = (a, b) => Math.atan2(a, b) / R, dacot = (v) => Math.atan(1 / v) / R;
  const fA = (a) => { a -= 360 * Math.floor(a / 360); return a < 0 ? a + 360 : a; }, fH = (a) => { a -= 24 * Math.floor(a / 24); return a < 0 ? a + 24 : a; };
  const a = x.split("-").map(Number); let y = a[0], m = a[1]; if (m <= 2) { y -= 1; m += 12; } const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + a[2] + B - 1524.5 - L.lng / (15 * 24);
  const sun = (t) => { const D = jd + t - 2451545, g = fA(357.529 + 0.98560028 * D), q = fA(280.459 + 0.98564736 * D), l = fA(q + 1.915 * dsin(g) + 0.02 * dsin(2 * g)), e = 23.439 - 0.00000036 * D;
    return { decl: dasin(dsin(e) * dsin(l)), eqt: q / 15 - fH(datan2(dcos(e) * dsin(l), dcos(l)) / 15) }; };
  const mid = (t) => fH(12 - sun(t).eqt);
  const ang = (an, t, ccw) => { const dc = sun(t).decl, T = dacos((-dsin(an) - dsin(dc) * dsin(L.lat)) / (dcos(dc) * dcos(L.lat))) / 15; return mid(t) + (ccw ? -T : T); };
  const adj = L.tz - L.lng / 15, dc = sun(13 / 24).decl;
  const hh = { fajr: ang(18.5, 5 / 24, true) + adj, dhuhr: mid(12 / 24) + adj, asr: ang(-dacot(1 + dtan(Math.abs(L.lat - dc))), 13 / 24) + adj, maghrib: ang(0.833, 18 / 24) + adj };
  hh.isha = hh.maghrib + (isRamadan(x) ? 2 : 1.5);
  const out = {}; for (const k in hh) { const mm = Math.round(fH(hh[k]) * 60); out[k] = pad(Math.floor(mm / 60) % 24) + ":" + pad(mm % 60); } return out;
}
const debtPaid = (it) => (it.payments && it.payments.length) ? it.payments.reduce((t, x) => t + Number(x.amount || 0), 0) : (it.settled ? Number(it.amount || 0) : 0);
const debtLeft = (it) => Math.max(0, Number(it.amount || 0) - debtPaid(it));

/** Every notification the user should get today, each with the local minute it is due at. */
export function plan(data, nowMs) {
  const g = (data && data.settings) || {}, n = Object.assign({ task: 15, morning: "09:00", adhan: "at", salary: true, fixedDay: 27 }, g.notify || {});
  const L = location(g), local = new Date(nowMs + L.tz * 3600e3), today = isoUTC(local), y = local.getUTCFullYear(), mo = local.getUTCMonth(), dom = local.getUTCDate();
  const ym = today.slice(0, 7), ld = lastDayOf(y, mo), items = Array.isArray(data.items) ? data.items : [], money = data.money || {};
  const secName = (k) => ((data.sections || []).find((s) => s.k === k) || {}).n || "";
  const tasks = items.filter((i) => i && i.kind === "task" && !i.done && i.status !== "done");
  const out = [], base = validTime(n.morning) ? toMin(n.morning) : 9 * 60;
  // 1) تذكير قبل المهمة
  const lead = Number(n.task) || 0;
  if (lead > 0) for (const t of tasks) {
    if (t.date !== today || !validTime(t.time)) continue;
    const at = toMin(t.time) - lead; if (at < 0) continue;
    out.push({ at, key: "t:" + t.id + ":" + t.date + ":" + t.time, title: lead >= 60 ? "بعد ساعة: " + t.title : "بعد " + lead + " دقيقة: " + t.title,
      body: fmtT(t.time) + (secName(t.section) ? " · " + secName(t.section) : ""), tag: "task-" + t.id });
  }
  // 2) ملخص الصبح
  if (validTime(n.morning)) {
    const mine = tasks.filter((t) => t.date === today), late = tasks.filter((t) => isISO(t.date) && t.date < today);
    const first = mine.slice().sort((a, b) => String(a.time || "99").localeCompare(String(b.time || "99"))).slice(0, 3).map((t) => (validTime(t.time) ? fmtT(t.time) + " " : "") + t.title);
    const body = mine.length || late.length
      ? [mine.length ? "عندك " + count(mine.length) + " اليوم" : "ما عندك مهام جديدة اليوم", late.length ? count(late.length) + " متأخرة" : null].filter(Boolean).join(" و") + (first.length ? ": " + first.join("، ") : "")
      : "يومك فاضي للحين. افتح زِمام وقل اللي عندك.";
    out.push({ at: toMin(n.morning), key: "m:" + today, title: "صباح الخير، هذا يومك", body, tag: "morning" });
  }
  // 3) الأذان
  if (n.adhan && n.adhan !== "off") {
    const off = n.adhan === "at" ? 0 : Number(n.adhan) || 0, pt = prayerTimes(today, L), fri = new Date(Date.UTC(y, mo, dom)).getUTCDay() === 5;
    for (const [k, nm] of PRAYERS) {
      const name = fri && k === "dhuhr" ? "الجمعة" : nm, at = toMin(pt[k]) - off; if (at < 0) continue;
      out.push({ at, key: "p:" + today + ":" + k, title: off ? "باقي " + off + " دقائق على أذان " + name : "حان الآن أذان " + name,
        body: "صلاة " + name + " · " + fmtT(pt[k]) + " · " + L.n, tag: "adhan" });
    }
  }
  // 4) يوم الراتب
  if (n.salary !== false) {
    const src = (money.sources || []).filter((s) => Number(s.day) >= 1 && Math.min(Number(s.day), ld) === dom);
    if (src.length) out.push({ at: base, key: "s:" + today, title: "اليوم يوم الراتب",
      body: src.map((s) => s.name + " " + fmtN(s.amount) + " ر.س").join("، "), tag: "salary" });
  }
  // 5) المصروفات الثابتة اللي ما انسددت
  const fd = Number(n.fixedDay) || 0;
  if (fd > 0 && dom >= Math.min(fd, ld)) {
    const un = (money.fixed || []).filter((f) => !(f.paid && f.paid[ym]));
    if (un.length) out.push({ at: base + 1, key: "f:" + today, title: "مصروفات ثابتة ما انسددت",
      body: "باقي " + un.length + " بمجموع " + fmtN(un.reduce((t, f) => t + Number(f.amount || 0), 0)) + " ر.س: " + un.slice(0, 3).map((f) => f.name || f.cat).join("، ") + (ld - dom ? ". الشهر يخلص بعد " + (ld - dom) + " يوم." : ". اليوم آخر يوم في الشهر."), tag: "fixed" });
  }
  // 6) ديون مستحقة اليوم أو بكرة
  const tm = addDaysISO(today, 1), dues = items.filter((i) => i && i.kind === "debt" && (i.due === today || i.due === tm) && debtLeft(i) > 0);
  if (dues.length && validTime(n.morning)) out.push({ at: base + 2, key: "d:" + today, title: "ديون مستحقة",
    body: dues.slice(0, 3).map((d) => (d.dir === "owed" ? "لك عند " : "عليك لـ") + (d.person || d.title) + " " + fmtN(debtLeft(d)) + " ر.س " + (d.due === today ? "اليوم" : "بكرة")).join("، "), tag: "debts" });
  return { today, nowMin: local.getUTCHours() * 60 + local.getUTCMinutes(), items: out };
}
/** Only what is due now: within the last 10 minutes, so a missed run still catches up. */
export function dueNow(data, nowMs) { const p = plan(data, nowMs); return p.items.filter((e) => e.at <= p.nowMin && p.nowMin < e.at + 10); }
