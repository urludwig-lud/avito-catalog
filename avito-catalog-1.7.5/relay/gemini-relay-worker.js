/**
 * gemini-relay-worker.js
 * Cloudflare Worker-релей для Google Gemini API (generativelanguage.googleapis.com).
 *
 * Зачем: Google блокирует запросы к Gemini API с российских IP.
 * Worker выполняется на серверах Cloudflare за границей, поэтому приложение
 * шлёт запросы на worker, а worker пересылает их в Google и возвращает ответ.
 *
 * Логика:
 *  1) Если задана переменная окружения RELAY_SECRET — первый сегмент пути
 *     обязан совпадать с секретом (иначе 403 JSON), этот сегмент отрезается.
 *  2) Оставшийся путь обязан начинаться с /v1beta/ (иначе 404 JSON).
 *  3) Запрос пересылается на (env.GOOGLE_BASE || 'https://generativelanguage.googleapis.com')
 *     + оставшийся путь + исходный query. Method и тело сохраняются.
 *  4) Из заголовков прокидывается только Content-Type
 *     (host, cf-*, sec-fetch-*, referer, origin — убираются).
 *  5) Ответ Google возвращается как есть: status, body, content-type.
 *
 * Совместим с Node 18+ (глобальный fetch / Request / Response) для локальных тестов.
 */

function jsonError(status, error, message) {
  return new Response(JSON.stringify({ error, message }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      let pathname = url.pathname;

      // 1) Проверка секрета (если задан).
      const secret = env && typeof env.RELAY_SECRET === 'string' && env.RELAY_SECRET.trim()
        ? env.RELAY_SECRET.trim()
        : null;

      if (secret) {
        const segments = pathname.split('/').filter((s) => s.length > 0);
        if (segments.length === 0 || segments[0] !== secret) {
          return jsonError(403, 'forbidden', 'Invalid or missing relay secret');
        }
        // Отрезаем секретный сегмент.
        pathname = '/' + segments.slice(1).join('/');
      }

      // 2) Оставшийся путь обязан начинаться с /v1beta/
      if (!pathname.startsWith('/v1beta/')) {
        return jsonError(404, 'not_found', 'Only /v1beta/ paths are allowed');
      }

      // 3) Целевой URL у Google (или у mock-сервера в тестах).
      const base = (env && typeof env.GOOGLE_BASE === 'string' && env.GOOGLE_BASE.trim())
        ? env.GOOGLE_BASE.trim().replace(/\/+$/, '')
        : 'https://generativelanguage.googleapis.com';
      const target = base + pathname + url.search;

      // 4) Заголовки: прокидываем только Content-Type.
      const headers = new Headers();
      const contentType = request.headers.get('content-type');
      if (contentType) headers.set('Content-Type', contentType);

      // Тело: для GET/HEAD тела быть не может.
      const method = request.method.toUpperCase();
      const hasBody = method !== 'GET' && method !== 'HEAD';

      const upstream = await fetch(target, {
        method,
        headers,
        body: hasBody ? request.body : undefined,
        // Node (undici) требует duplex для streaming body; в Workers поле игнорируется.
        duplex: hasBody ? 'half' : undefined,
      });

      // 5) Ответ Google как есть: status, body, content-type.
      const respHeaders = new Headers();
      const upstreamContentType = upstream.headers.get('content-type');
      if (upstreamContentType) respHeaders.set('Content-Type', upstreamContentType);

      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: respHeaders,
      });
    } catch (err) {
      return jsonError(502, 'relay_error', String((err && err.message) || err));
    }
  },
};
