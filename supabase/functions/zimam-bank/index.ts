// زِمام: يستقبل رسالة البنك من أتمتة الآيفون، ويحوّلها إلى عملية في صندوق الوارد لصاحب المفتاح.
// الحماية: مفتاح خاص لكل حساب (يُحفظ مشفّراً SHA-256 فقط)، رسائل رموز التحقق تُرفض فوراً،
// أرقام البطاقات والحسابات تُخفى قبل أي معالجة، ونص الرسالة لا يُحفظ.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { isOtp, mask, norm, pushMsg, shape, SYSTEM } from "./core.js";
import { encryptPayload, vapidAuth } from "./webpush.js";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const sha = async (s: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map((b) => b.toString(16).padStart(2, "0")).join("");
const riyadhToday = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const key = (req.headers.get("x-zimam-key") ?? "").trim();
  if (!/^zm_[A-Za-z0-9_-]{40,60}$/.test(key)) return json({ error: "unauthorized" }, 401);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: k } = await admin.from("zm_bank_keys").select("user_id,day,calls").eq("key_hash", await sha(key)).maybeSingle();
  if (!k) return json({ error: "unauthorized" }, 401);

  // حد يومي لكل حساب حتى لو تسرب المفتاح ما يستنزف الرصيد
  const day = riyadhToday(), calls = k.day === day ? k.calls : 0;
  if (calls >= 150) return json({ error: "limit" }, 429);
  await admin.from("zm_bank_keys").update({ day, calls: calls + 1, last_used: new Date().toISOString() }).eq("user_id", k.user_id);

  let text = "";
  const raw = (await req.text()).slice(0, 8000);
  try { const b = JSON.parse(raw); text = String(b?.text ?? ""); } catch { text = raw; }
  text = text.trim();
  if (!text) return json({ error: "empty" }, 400);
  if (isOtp(text)) return json({ ok: true, skipped: "otp" }); // لا يُقرأ ولا يُحفظ

  const m = mask(text);
  const hash = await sha(k.user_id + "|" + norm(m));
  const { data: dup } = await admin.from("zm_bank_inbox").select("id").eq("user_id", k.user_id).eq("hash", hash).maybeSingle();
  if (dup) return json({ ok: true, skipped: "duplicate" });

  // تنظيف: العمليات المستوردة أقدم من 40 يوم ما لها حاجة
  await admin.from("zm_bank_inbox").delete().eq("user_id", k.user_id).neq("status", "new").lt("created_at", new Date(Date.now() - 40 * 864e5).toISOString());

  const today = riyadhToday();
  let row: Record<string, unknown> | null = null, understood = false;
  const ai = Deno.env.get("OPENAI_API_KEY");
  if (ai) {
    for (const model of [Deno.env.get("ZIMAM_LLM_MODEL") ?? "gpt-6-luna", "gpt-5-mini", "gpt-4o-mini"]) {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST", headers: { Authorization: "Bearer " + ai, "Content-Type": "application/json" },
        body: JSON.stringify({ model, response_format: { type: "json_object" },
          messages: [{ role: "system", content: SYSTEM }, { role: "user", content: "تاريخ اليوم: " + today + "\n<<<\n" + m + "\n>>>" }] }),
      });
      if (r.ok) {
        try { const o = JSON.parse((await r.json()).choices?.[0]?.message?.content ?? ""); understood = true; row = shape(o, today); } catch { /* try next */ }
        if (understood) break;
      } else if (r.status === 401 || r.status === 429) break;
    }
  }
  if (understood && !row) {
    // مو عملية (إعلان، مرفوضة…): نسجل البصمة بس عشان ما تتكرر القراءة
    await admin.from("zm_bank_inbox").insert({ user_id: k.user_id, hash, status: "ignored" });
    return json({ ok: true, skipped: "not_transaction" });
  }
  // إذا تعذر الذكاء: نحفظ النص بعد الإخفاء فقط، ليظهر لك وتدخله بنفسك
  const ins = row ? { user_id: k.user_id, hash, status: "new", ...row } : { user_id: k.user_id, hash, status: "new", kind: "unknown", note: m.slice(0, 400), date: today };
  const { error } = await admin.from("zm_bank_inbox").insert(ins);
  if (error) { console.error("insert", error.message); return json({ error: "store" }, 500); }
  try { await notify(admin, k.user_id, row); } catch (e) { console.error("notify", String(e)); }
  return json({ ok: true, added: row ? row.kind : "unknown" });
});

// إشعار فوري على أجهزة صاحب الحساب: وش انسجل، ووين، ومتى (يحترم إعداده في «حسابي»)
// deno-lint-ignore no-explicit-any
async function notify(admin: any, userId: string, row: Record<string, unknown> | null) {
  const { data: st } = await admin.from("zm_state").select("data").eq("user_id", userId).maybeSingle();
  const d = st?.data ?? {};
  if (d?.settings?.notify?.bank === false) return;
  const { data: subs } = await admin.from("zm_push_subs").select("id,endpoint,p256dh,auth").eq("user_id", userId);
  if (!subs?.length) return;
  const { data: cfgRows } = await admin.from("zm_config").select("key,value").in("key", ["vapid_public", "vapid_private_jwk", "vapid_subject"]);
  const cfg: Record<string, string> = {}; for (const r of cfgRows ?? []) cfg[r.key] = r.value;
  if (!cfg.vapid_public || !cfg.vapid_private_jwk) return;
  const jwk = JSON.parse(cfg.vapid_private_jwk), subject = "mailto:" + (cfg.vapid_subject || "zimam@example.com");
  const msg = JSON.stringify(pushMsg(row, d?.money?.sources, Date.now()));
  await Promise.all(subs.map(async (sub: { id: string; endpoint: string; p256dh: string; auth: string }) => {
    const body = await encryptPayload(msg, sub.p256dh, sub.auth);
    const r = await fetch(sub.endpoint, { method: "POST", body, headers: {
      Authorization: await vapidAuth(sub.endpoint, cfg.vapid_public, jwk, subject),
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "3600", Urgency: "high" } });
    if (r.status === 404 || r.status === 410) await admin.from("zm_push_subs").delete().eq("id", sub.id);
  }));
}
