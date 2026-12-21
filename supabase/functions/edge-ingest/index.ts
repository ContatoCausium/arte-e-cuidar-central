// Recebe sinais do computador da unidade (edge): batimento das câmeras e detecções.
// Autentica pelo token do agente (só o hash fica no banco). Usa a service role apenas aqui, no servidor.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SEVERITY: Record<string, string> = {
  fall: 'critical', person_on_floor: 'critical', bed_stand: 'high', bed_exit: 'high', bed_edge: 'high', no_motion: 'medium',
  camera_unstable: 'low', camera_offline: 'medium', low_quality: 'low', gateway_offline: 'high', service_degraded: 'medium',
};
const HEALTH = new Set(['online', 'unstable', 'offline', 'unknown']);
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

async function sha256(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' });
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!token.startsWith('aec_edge_')) return json(401, { error: 'Token do agente ausente.' });
  const { data: agent } = await db.from('edge_agents').select('id, unit_id').eq('token_hash', await sha256(token)).maybeSingle();
  if (!agent) return json(401, { error: 'Token do agente inválido.' });
  const now = new Date().toISOString();
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return json(400, { error: 'Corpo inválido.' });
  await db.from('edge_agents').update({ last_seen_at: now, version: String(body.agent_version ?? '') }).eq('id', agent.id);

  const devices = new Map<string, { id: string; environment_id: string | null }>();
  const { data: rows } = await db.from('devices').select('id, code, environment_id').eq('unit_id', agent.unit_id);
  for (const r of rows ?? []) devices.set(r.code, r);

  if (body.kind === 'heartbeat') {
    const list = Array.isArray(body.cameras) ? body.cameras.slice(0, 64) : [];
    for (const c of list) {
      const d = devices.get(String(c.code));
      if (!d || !HEALTH.has(c.health)) continue;
      await db.from('devices').update({
        health: c.health, fps: typeof c.fps === 'number' ? c.fps : null, last_heartbeat_at: now,
        ...(c.last_frame_at ? { last_frame_at: c.last_frame_at } : {}),
      }).eq('id', d.id);
    }
    return json(200, { ok: true, updated: list.length });
  }

  if (body.kind === 'detection') {
    const d = devices.get(String(body.code));
    if (!d) return json(404, { error: 'Câmera não cadastrada nesta unidade.' });
    const type = String(body.type);
    if (!SEVERITY[type]) return json(400, { error: 'Tipo de evento desconhecido.' });
    const score = typeof body.score === 'number' && body.score >= 0 && body.score <= 1 ? body.score : null;
    const at = typeof body.detected_at === 'string' ? body.detected_at : now;
    let snapshot_path: string | null = null;
    if (typeof body.snapshot_jpeg_b64 === 'string' && body.snapshot_jpeg_b64.length < 2_000_000) {
      const bytes = Uint8Array.from(atob(body.snapshot_jpeg_b64), (ch) => ch.charCodeAt(0));
      snapshot_path = `${agent.unit_id}/${d.id}/${Date.now()}.jpg`;
      const up = await db.storage.from('evidence').upload(snapshot_path, bytes, { contentType: 'image/jpeg' });
      if (up.error) snapshot_path = null;
    }
    const { data: det, error } = await db.from('detections').insert({
      device_id: d.id, unit_id: agent.unit_id, type, score, model: String(body.model ?? 'desconhecido'), detected_at: at, snapshot_path,
    }).select('id').single();
    if (error) return json(500, { error: error.message });
    const { data: inc } = await db.from('incidents').insert({
      unit_id: agent.unit_id, environment_id: d.environment_id, device_id: d.id, detection_id: det.id, type,
      severity: SEVERITY[type], detected_at: at, score, model: String(body.model ?? 'desconhecido'), simulated: body.simulated === true,
    }).select('id').single();
    if (inc) await db.from('incident_events').insert({ incident_id: inc.id, actor_name: 'Sistema', action: 'detected', to_status: 'open', note: `Detectado pelo modelo ${body.model ?? ''}`.trim() });
    return json(201, { ok: true, incident_id: inc?.id ?? null });
  }
  return json(400, { error: 'kind deve ser heartbeat ou detection.' });
});
