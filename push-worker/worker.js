// Servidorzinho de avisos instantâneos do Minha Escala (Cloudflare Worker).
//
// Como funciona:
// 1. O aplicativo registra o aparelho aqui (POST /register) com o token
//    de push do aparelho. Os tokens ficam guardados no KV.
// 2. Quando uma versão nova é publicada no GitHub, o fluxo de publicação
//    chama POST /notify (com segredo) e este Worker manda a notificação
//    para todos os aparelhos registrados, via Firebase Cloud Messaging
//    (entrega do Expo Push Service sobre o FCM).
// 3. A verificação de 15 minutos dentro do aplicativo continua como
//    reserva, caso o aviso instantâneo não chegue.
//
// Limites gratuitos: Cloudflare Workers 100 mil pedidos/dia; Firebase
// Cloud Messaging sem custo por aviso (teto de 600 mil/minuto).
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const TOKEN_RE = /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });

async function register(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'invalid-json' }, 400); }
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (!TOKEN_RE.test(token)) return json({ error: 'invalid-token' }, 400);
  const version = typeof body?.version === 'string' ? body.version.slice(0, 20) : '';
  await env.PUSH_TOKENS.put(token, JSON.stringify({ version, at: Date.now() }));
  return json({ ok: true });
}

async function notify(request, env) {
  if (!env.NOTIFY_SECRET || request.headers.get('x-notify-secret') !== env.NOTIFY_SECRET) {
    return json({ error: 'unauthorized' }, 401);
  }
  let body = {};
  try { body = await request.json(); } catch {}
  const version = typeof body?.version === 'string' ? body.version.replace(/^v/, '').slice(0, 20) : '';
  if (!/^\d+\.\d+\.\d+$/.test(version)) return json({ error: 'invalid-version' }, 400);

  const tokens = [];
  let cursor;
  do {
    const page = await env.PUSH_TOKENS.list({ cursor, limit: 1000 });
    for (const k of page.keys) tokens.push(k.name);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  let sent = 0, removed = 0, failed = 0;
  for (let i = 0; i < tokens.length; i += 100) {
    const batch = tokens.slice(i, i + 100);
    const messages = batch.map(to => ({
      to,
      title: 'Nova versão do Minha Escala disponível',
      body: `Versão ${version} — toque para ver e atualizar dentro do aplicativo.`,
      data: { type: 'app-update', version },
      channelId: 'atualizacoes',
      priority: 'high',
    }));
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(messages),
      });
      const data = await res.json().catch(() => null);
      const tickets = Array.isArray(data?.data) ? data.data : [];
      for (let j = 0; j < batch.length; j++) {
        const ticket = tickets[j];
        if (ticket?.status === 'ok') sent++;
        else {
          failed++;
          if (ticket?.details?.error === 'DeviceNotRegistered') {
            await env.PUSH_TOKENS.delete(batch[j]).catch(() => {});
            removed++;
          }
        }
      }
    } catch { failed += batch.length; }
  }
  return json({ ok: true, version, devices: tokens.length, sent, failed, removed });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/') {
      return json({ ok: true, service: 'minha-escala-push' });
    }
    if (request.method === 'POST' && url.pathname === '/register') return register(request, env);
    if (request.method === 'POST' && url.pathname === '/notify') return notify(request, env);
    return json({ error: 'not-found' }, 404);
  },
};
