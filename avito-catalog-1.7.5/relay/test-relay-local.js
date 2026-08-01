/**
 * test-relay-local.js
 * Локальный тест воркера-релея без Cloudflare.
 * Поднимает mock-«Google» на http://127.0.0.1 и гоняет worker.fetch() с Request.
 *
 * Запуск:  node relay/test-relay-local.js
 * Требуется Node 18+ (глобальный fetch/Request/Response).
 */

const http = require('http');
const worker = require('./gemini-relay-worker.js').default;

const results = [];

function check(name, cond, extra) {
  results.push({ name, ok: !!cond, extra });
  console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (extra ? '  | ' + extra : ''));
}

// --- mock-«Google» ------------------------------------------------------------
// Запоминает последний запрос (method, url, body, headers), отвечает JSON-ом.
let lastRequest = null;
const mock = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    lastRequest = {
      method: req.method,
      url: req.url,
      body: Buffer.concat(chunks).toString('utf8'),
      headers: req.headers,
    };
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, echoPath: req.url, echoBody: lastRequest.body }));
  });
});

async function main() {
  await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
  const port = mock.address().port;
  const base = `http://127.0.0.1:${port}`;
  const env = { GOOGLE_BASE: base, RELAY_SECRET: 's3cret' };
  const relayUrl = 'https://gemini-relay.test.workers.dev'; // хост не важен, worker берёт только путь

  // --- кейс а) POST generateContent с секретом доходит до мока ---------------
  lastRequest = null;
  const payload = JSON.stringify({ contents: [{ parts: [{ text: 'привет' }] }] });
  const reqA = new Request(
    relayUrl + '/s3cret/v1beta/models/gemini-2.5-flash:generateContent?key=K',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Эти заголовки НЕ должны уйти к «Google»:
        'Origin': 'https://evil.example',
        'Referer': 'https://evil.example/page',
        'CF-Ray': 'fake-ray',
        'Sec-Fetch-Mode': 'cors',
      },
      body: payload,
    }
  );
  const resA = await worker.fetch(reqA, env);
  const bodyA = await resA.json();

  check('a) status 200', resA.status === 200, 'status=' + resA.status);
  check('a) секрет отрезан от пути',
    lastRequest && lastRequest.url.startsWith('/v1beta/models/gemini-2.5-flash:generateContent'),
    lastRequest && lastRequest.url);
  check('a) query сохранён (?key=K)',
    lastRequest && lastRequest.url.includes('key=K'));
  check('a) тело дошло без изменений',
    lastRequest && lastRequest.body === payload);
  check('a) content-type прокинут',
    lastRequest && String(lastRequest.headers['content-type']).includes('application/json'));
  // Воркер передаёт к «Google» только Content-Type. Сам HTTP-клиент (fetch)
  // добавляет свои служебные заголовки (host, accept, в Node — sec-fetch-mode
  // и т.п.) — это нормально и не является «прокидыванием» заголовков клиента.
  // Проверяем, что заголовки из исходного запроса клиента НЕ прокинуты:
  check('a) лишние заголовки не прокинуты (origin/referer/cf-ray)',
    lastRequest && lastRequest.headers.origin === undefined
      && lastRequest.headers.referer === undefined
      && lastRequest.headers['cf-ray'] === undefined,
    lastRequest && JSON.stringify(lastRequest.headers));
  check('a) ответ мока возвращён клиенту',
    bodyA && bodyA.ok === true && bodyA.echoBody === payload);

  // --- кейс б) запрос без секрета → 403 ---------------------------------------
  const reqB = new Request(relayUrl + '/v1beta/models?key=K', { method: 'GET' });
  const resB = await worker.fetch(reqB, env);
  const bodyB = await resB.json();
  check('б) без секрета → 403 JSON',
    resB.status === 403 && bodyB && bodyB.error === 'forbidden',
    'status=' + resB.status);

  // неверный секрет — тоже 403
  const reqB2 = new Request(relayUrl + '/wrong/v1beta/models?key=K', { method: 'GET' });
  const resB2 = await worker.fetch(reqB2, env);
  check('б) неверный секрет → 403', resB2.status === 403, 'status=' + resB2.status);

  // --- кейс в) путь не под /v1beta/ → 404 --------------------------------------
  const reqC = new Request(relayUrl + '/s3cret/evil/path?key=K', { method: 'GET' });
  const resC = await worker.fetch(reqC, env);
  const bodyC = await resC.json();
  check('в) путь вне /v1beta/ → 404 JSON',
    resC.status === 404 && bodyC && bodyC.error === 'not_found',
    'status=' + resC.status);

  // --- кейс г) GET списка моделей проксируется ----------------------------------
  lastRequest = null;
  const reqD = new Request(relayUrl + '/s3cret/v1beta/models?key=K&pageSize=100', { method: 'GET' });
  const resD = await worker.fetch(reqD, env);
  const bodyD = await resD.json();
  check('г) GET /v1beta/models → 200', resD.status === 200, 'status=' + resD.status);
  check('г) путь и query дошли до мока',
    lastRequest && lastRequest.method === 'GET'
      && lastRequest.url === '/v1beta/models?key=K&pageSize=100',
    lastRequest && lastRequest.url);
  check('г) ответ мока возвращён клиенту',
    bodyD && bodyD.ok === true && bodyD.echoPath === '/v1beta/models?key=K&pageSize=100');

  // --- итог ----------------------------------------------------------------------
  const failed = results.filter((r) => !r.ok);
  console.log('----------------------------------------');
  console.log(failed.length === 0
    ? `PASS: все ${results.length} проверок успешны`
    : `FAIL: ${failed.length} из ${results.length} проверок не прошли`);
  const code = failed.length === 0 ? 0 : 1;
  // Рвём keep-alive соединения, чтобы сервер смог закрыться.
  if (typeof mock.closeAllConnections === 'function') mock.closeAllConnections();
  mock.close(() => {
    // Небольшая задержка: даём undici/libuv завершить закрытие handle-ов,
    // иначе на Windows process.exit падает с UV-assertion.
    setTimeout(() => process.exit(code), 100);
  });
}

main().catch((err) => {
  console.error('FATAL', err);
  mock.close(() => process.exit(1));
});
