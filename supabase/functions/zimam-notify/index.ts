// زِمام: يرسل الإشعارات المستحقة كل دقيقة (يشغّله pg_cron)، ويرسل إشعار تجربة لصاحب الحساب.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { dueNow } from "./core.js";
import { encryptPayload, vapidAuth } from "./webpush.js";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfgRows } = await admin.from("zm_config").select("key,value");
  const cfg: Record<string, string> = {}; for (const r of cfgRows ?? []) cfg[r.key] = r.value;
  if (!cfg.vapid_public || !cfg.vapid_private_jwk) return json({ error: "not_configured" }, 503);
  const jwk = JSON.parse(cfg.vapid_private_jwk), subject = "mailto:" + (cfg.vapid_subject || "zimam@example.com");

  const send = async (sub: Sub, msg: Record<string, unknown>) => {
    try {
      const body = await encryptPayload(JSON.stringify(msg), sub.p256dh, sub.auth);
      const r = await fetch(sub.endpoint, { method: "POST", body, headers: {
        Authorization: await vapidAuth(sub.endpoint, cfg.vapid_public, jwk, subject),
        "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "3600", Urgency: "high" } });
      if (r.status === 404 || r.status === 410) { await admin.from("zm_push_subs").delete().eq("id", sub.id); return false; }
      if (!r.ok) console.error("push", r.status, (await r.text()).slice(0, 200));
      return r.ok;
    } catch (e) { console.error("push error", String(e)); return false; }
  };

  const isCron = !!cfg.cron_secret && req.headers.get("x-cron-secret") === cfg.cron_secret;
  if (!isCron) {
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: auth } = await userClient.auth.getUser();
    if (!auth?.user) return json({ error: "unauthorized" }, 401);
    let body: Record<string, unknown> = {}; try { body = await req.json(); } catch { /* empty */ }
    if (body.action !== "test") return json({ error: "bad_request" }, 400);
    const { data: subs } = await admin.from("zm_push_subs").select("id,user_id,endpoint,p256dh,auth").eq("user_id", auth.user.id);
    let sent = 0;
    for (const s of (subs ?? []) as Sub[]) if (await send(s, { title: "زِمام", body: "الإشعارات شغّالة على هذا الجهاز", tag: "test" })) sent++;
    return json({ sent });
  }

  const { data: subs } = await admin.from("zm_push_subs").select("id,user_id,endpoint,p256dh,auth");
  const byUser = new Map<string, Sub[]>(); for (const s of (subs ?? []) as Sub[]) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
  if (!byUser.size) return json({ users: 0, sent: 0 });
  const { data: states } = await admin.from("zm_state").select("user_id,data").in("user_id", [...byUser.keys()]);
  const now = Date.now(); let sent = 0;
  for (const st of states ?? []) {
    const due = dueNow(st.data ?? {}, now); if (!due.length) continue;
    // claim each notification first, so two overlapping runs never send it twice
    const { data: claimed } = await admin.from("zm_notify_log")
      .upsert(due.map((e) => ({ user_id: st.user_id, key: e.key })), { onConflict: "user_id,key", ignoreDuplicates: true }).select("key");
    const keys = new Set((claimed ?? []).map((c: { key: string }) => c.key));
    for (const e of due) if (keys.has(e.key)) for (const s of byUser.get(st.user_id) ?? []) if (await send(s, { title: e.title, body: e.body, tag: e.tag })) sent++;
  }
  if (new Date(now).getUTCMinutes() === 7) await admin.from("zm_notify_log").delete().lt("sent_at", new Date(now - 3 * 864e5).toISOString());
  return json({ users: byUser.size, sent });
});
