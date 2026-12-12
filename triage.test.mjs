import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import { server } from './server.mjs';

server.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}/api/triage`;

async function post(body) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  return { code: response.status, data: await response.json() };
}
try {
  for (const body of ['{', '', 'null', '{}', '{"text":null}', '{"text":42}', '{"text":[]}', '{"text":""}', '{"text":"  \\t"}']) {
    await test(`invalid input: ${JSON.stringify(body)}`, async () => {
      assert.deepEqual(await post(body), { code: 400, data: { status: 'invalid_input' } });
    });
  }
  for (const [text, topic] of [['Когда доставка?', 'delivery'], ['Какая цена?', 'pricing'], ['Здравствуйте', 'other']]) {
    await test(`ready: ${topic}`, async () => {
      assert.deepEqual(await post(JSON.stringify({ text })), { code: 200, data: { status: 'ready', topic, draft: 'Спасибо за обращение. Уточним детали заявки.' } });
    });
  }
  for (const marker of ['[error]', '[bad-json]', '[bad-topic]', '[empty-draft]', '[timeout]']) {
    await test(`manual review: ${marker}`, async () => {
      const start = performance.now();
      assert.deepEqual(await post(JSON.stringify({ text: marker })), { code: 200, data: { status: 'manual_review', topic: null, draft: null } });
      if (marker === '[timeout]') assert.ok(performance.now() - start < 1000, 'Must not wait for the full 1200 ms mock delay');
    });
  }
} finally {
  await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
}
