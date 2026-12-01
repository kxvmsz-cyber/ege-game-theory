// После npm install: npm test. Проверяет настоящие Express и SQLite.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');

async function openPort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Сервер запускается во временной папке, чтобы не изменять пользовательскую БД.
test('ПР8–10: статьи, лайки, сохранение, права на удаление', { timeout: 30000 }, async () => {
  const port = await openPort();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ege-api-test-'));
  const child = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(port), EGE_DATA_DIR: temp },
    stdio: 'pipe'
  });
  const base = `http://127.0.0.1:${port}`;
  try {
    let started = false;
    for (let i = 0; i < 80; i++) {
      try {
        const check = await fetch(`${base}/api/health`);
        if (check.ok) { started = true; break; }
      } catch {} // Сервер ещё запускается.
      if (child.exitCode !== null) break;
      await delay(100);
    }
    assert.ok(started, 'Express должен запуститься на порту ' + port);

    const first = await fetch(`${base}/api/posts`);
    assert.equal(first.status, 200);
    const cookieHeader = first.headers.get('set-cookie');
    assert.ok(cookieHeader, 'сервер выдаёт подписанный cookie');
    const cookie = cookieHeader.split(';')[0];
    const auth = { Cookie: cookie };
    const posts = await first.json();
    assert.equal(posts.length, 3);

    // Первое нажатие ставит лайк, повторный идентичный запрос не накручивает его.
    const likeHeaders = { ...auth, 'Content-Type': 'application/json' };
    const setLike = (liked) => fetch(`${base}/api/posts/1/like`, {
      method: 'PATCH', headers: likeHeaders, body: JSON.stringify({ liked })
    });
    let res = await setLike(true);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { liked: true, likes: 1, changed: true });
    res = await setLike(true);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { liked: true, likes: 1, changed: false });

    // Второе нажатие снимает лайк. После F5 сервер вернёт liked = 0.
    res = await setLike(false);
    assert.deepEqual(await res.json(), { liked: false, likes: 0, changed: true });
    res = await fetch(`${base}/api/posts/1`, { headers: auth });
    const afterUnlike = await res.json();
    assert.equal(afterUnlike.likes, 0);
    assert.equal(afterUnlike.liked, 0);
    res = await setLike(false);
    assert.deepEqual(await res.json(), { liked: false, likes: 0, changed: false });

    // Можно поставить лайк заново, но не дважды одновременно.
    res = await setLike(true);
    assert.deepEqual(await res.json(), { liked: true, likes: 1, changed: true });
    res = await fetch(`${base}/api/posts/1`);
    const otherVisitor = await res.json();
    assert.equal(otherVisitor.likes, 1, 'общий счётчик доступен всем');
    assert.equal(otherVisitor.liked, 0, 'другой браузер ещё не оценивал статью');

    // Нельзя отправлять некорректное состояние лайка.
    res = await fetch(`${base}/api/posts/1/like`, { method: 'PATCH', headers: auth });
    assert.equal(res.status, 400);

    const newPost = { title: 'Пробный совет для ЕГЭ', text: 'Надо сначала выписать все возможные ходы, затем определить выигрышные позиции.', tags: '#Python #ЕГЭ' };
    res = await fetch(`${base}/api/posts`, {
      method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(newPost)
    });
    assert.equal(res.status, 201);
    const added = await res.json();
    assert.equal(added.title, newPost.title);
    assert.ok(added.is_owner);
    res = await fetch(`${base}/api/posts/${added.id}`, { headers: auth });
    assert.equal((await res.json()).text, newPost.text);

    // Другой браузер (без owner cookie) не может удалить чужую статью.
    res = await fetch(`${base}/api/posts/${added.id}`, { method: 'DELETE' });
    assert.equal(res.status, 403);
    res = await fetch(`${base}/api/posts/${added.id}`, { method: 'DELETE', headers: auth });
    assert.equal(res.status, 200);
    res = await fetch(`${base}/api/posts/${added.id}`, { headers: auth });
    assert.equal(res.status, 404);
    assert.ok(fs.existsSync(path.join(temp, 'blog.db')));
  } finally {
    child.kill();
    // Windows может держать файлы открытыми сразу после завершения теста;
    // удаление временной папки допускает пропуск при этой ошибке.
    try { fs.rmSync(temp, { recursive: true, force: true }); } catch {}
  }
});
