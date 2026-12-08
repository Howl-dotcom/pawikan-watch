// Inbound SMS -> report. Deploy: supabase functions deploy sms-webhook --no-verify-jwt
// Set secret: supabase secrets set SMS_KEY=<long-random-string>; point the gateway's inbound webhook to
// https://<ref>.supabase.co/functions/v1/sms-webhook?key=<SMS_KEY>   (confirm your gateway's inbound support first)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const T = ['sighting','live_stranding','dead_stranding','entanglement_injury','poaching'], C = ['unknown','critical','injured','weak','healthy','dead'], U = ['immediate','hours','routine'], H = ['ongoing','exposure','none'];
Deno.serve(async (req) => {
  if (new URL(req.url).searchParams.get('key') !== Deno.env.get('SMS_KEY')) return new Response('forbidden', { status: 403 });
  let b: any = {}; try { b = await req.json(); } catch { b = Object.fromEntries(await req.formData().catch(() => new FormData())); }
  const text = String(b.message ?? b.text ?? b.content ?? '').trim(), from = String(b.number ?? b.from ?? b.sender ?? '');
  const m = text.match(/^PW\s+(\d)\s+(\d)\s+(\d)\s+(\d)\s+(-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?|-)\s*(.*)$/i);
  if (!m || !T[+m[1]-1] || !C[+m[2]] || !U[+m[3]-1] || !H[+m[4]-1]) return new Response('unparsed', { status: 200 });
  const [lat, lng] = m[5] === '-' ? [null, null] : m[5].split(',').map(Number);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { error } = await sb.from('reports').insert({ id: crypto.randomUUID(), incident_type: T[+m[1]-1], animal_condition: C[+m[2]], urgency: U[+m[3]-1], threat: H[+m[4]-1], lat, lng, notes: m[6] || null, reporter_name: from, source: 'sms' });
  return new Response(error ? error.message : 'ok', { status: error ? 500 : 200 });
});
