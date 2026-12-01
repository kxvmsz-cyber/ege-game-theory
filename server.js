// ПР8 — Express и маршруты API. ПР9–10 — SQLite и асинхронный Fetch на клиенте.
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { run, get, all, initializeDatabase } = require('./db');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const publicDir = path.join(ROOT, 'public');

// Сохраняем исходную структуру для уже работающего GitHub Pages (корень),
// но для практической №8 создаём настоящую папку public для Express.
for (const name of ['assets', 'css', 'js']) {
  fs.cpSync(path.join(ROOT, name), path.join(publicDir, name), { recursive: true, force: true });
}
for (const name of ['index.html', 'theory.html', 'tasks.html', 'random.html', 'quiz.html', 'results.html']) {
  fs.mkdirSync(publicDir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, name), path.join(publicDir, name));
}

app.disable('x-powered-by');
app.use(express.json({ limit: '50kb' }));

// Раздаём АКТУАЛЬНЫЕ файлы из корня проекта (где их редактируют в VS Code).
// В предыдущей версии Express читал копию из public/, созданную при npm start.
// После правки js/articles.js браузер мог показывать старую версию вплоть до
// перезапуска сервера — из-за этого кнопка лайка казалась неисправной.
const noCache = res => res.setHeader('Cache-Control', 'no-store');
for (const name of ['assets', 'css', 'js']) {
  app.use(`/${name}`, express.static(path.join(ROOT, name), { setHeaders: noCache }));
}
const pages = ['index.html', 'theory.html', 'tasks.html', 'random.html', 'quiz.html', 'results.html'];
for (const page of pages) {
  app.get(`/${page}`, (req, res) => {
    noCache(res);
    res.sendFile(path.join(ROOT, page));
  });
}
app.get('/', (req, res) => {
  noCache(res);
  res.sendFile(path.join(ROOT, 'index.html'));
});
// Папка public/ остаётся для демонстрации ПР8, но не используется как
// основной источник редактируемых файлов.
app.use(express.static(publicDir, { setHeaders: noCache }));

// Подписываем cookie, чтобы нельзя было просто вписать любой идентификатор.
// Важно: без учётных записей это ограничение одного лайка НА БРАУЗЕР,
// а не абсолютная защита от намеренного создания новых посетителей.
const secretFile = path.join(process.env.EGE_DATA_DIR ? path.resolve(process.env.EGE_DATA_DIR) : path.join(ROOT, 'data'), 'cookie-secret');
fs.mkdirSync(path.dirname(secretFile), { recursive: true });
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
const cookieSecret = fs.readFileSync(secretFile, 'utf8');
const signature = id => crypto.createHmac('sha256', cookieSecret).update(id).digest('hex');

app.use('/api', (req, res, next) => {
  const cookie = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith('ege_visitor='));
  const value = cookie ? cookie.slice('ege_visitor='.length) : '';
  const match = /^([0-9a-f-]{36})\.([0-9a-f]{64})$/.exec(value);
  let id;
  if (match) {
    const expected = signature(match[1]);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(match[2]))) id = match[1];
  }
  if (!id) {
    id = crypto.randomUUID();
    res.cookie('ege_visitor', `${id}.${signature(id)}`, {
      httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 365 * 86400 * 1000, path: '/'
    });
  }
  req.visitorId = id;
  next();
});

// Одинаковая обработка ошибок для асинхронных маршрутов.
const route = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const parseId = value => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
const selectColumns = `p.id, p.title, p.date, p.isoDate, p.text, p.tags, p.likes,
  EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id = p.id AND l.visitor_id = ?) AS liked,
  CASE WHEN p.owner_token = ? THEN 1 ELSE 0 END AS is_owner`;

app.get('/api/health', (req, res) => res.json({ ok: true, storage: 'SQLite' }));

// GET /api/posts — все публикации (ПР8, ПР9).
app.get('/api/posts', route(async (req, res) => {
  const posts = await all(`SELECT ${selectColumns} FROM posts p ORDER BY p.id DESC`, [req.visitorId, req.visitorId]);
  res.json(posts);
}));

// GET /api/posts/:id — публикация по номеру (дополнительное задание ПР8).
app.get('/api/posts/:id', route(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Неверный ID' });
  const post = await get(`SELECT ${selectColumns} FROM posts p WHERE p.id = ?`, [req.visitorId, req.visitorId, id]);
  if (!post) return res.status(404).json({ error: 'Публикация не найдена' });
  res.json(post);
}));

// POST /api/posts — валидация + параметризованный INSERT (ПР7, ПР9).
app.post('/api/posts', route(async (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const tags = typeof req.body?.tags === 'string' ? req.body.tags.trim() : '';
  if (title.length < 5 || title.length > 120 || text.length < 20 || text.length > 5000 || tags.length > 200) {
    return res.status(400).json({ error: 'Заголовок: 5–120 символов; текст: 20–5000; теги: до 200.' });
  }
  const now = new Date();
  const date = now.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  const isoDate = now.toISOString().slice(0, 10);
  const result = await run(
    'INSERT INTO posts (title, date, isoDate, text, tags, owner_token) VALUES (?, ?, ?, ?, ?, ?)',
    [title, date, isoDate, text, tags || '#ЕГЭ', req.visitorId]
  );
  const post = await get(`SELECT ${selectColumns} FROM posts p WHERE p.id = ?`,
    [req.visitorId, req.visitorId, result.lastID]);
  res.status(201).json(post);
}));

// ПР9–10: поставленный лайк можно снять; повторный одинаковый запрос не накручивает счётчик.
// PATCH /api/posts/:id/like, тело: { "liked": true } или { "liked": false }.
app.patch('/api/posts/:id/like', route(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Неверный ID' });
  if (typeof req.body?.liked !== 'boolean') {
    return res.status(400).json({ error: 'Передайте liked: true или false' });
  }
  const post = await get('SELECT id FROM posts WHERE id = ?', [id]);
  if (!post) return res.status(404).json({ error: 'Публикация не найдена' });

  // Первое нажатие — INSERT; второе — DELETE.
  // PRIMARY KEY (post_id, visitor_id) не позволяет засчитать один лайк дважды.
  const changed = req.body.liked
    ? await run('INSERT OR IGNORE INTO post_likes (post_id, visitor_id) VALUES (?, ?)', [id, req.visitorId])
    : await run('DELETE FROM post_likes WHERE post_id = ? AND visitor_id = ?', [id, req.visitorId]);

  // Количество голосов всегда пересчитываем по фактическим записям.
  await run('UPDATE posts SET likes = (SELECT COUNT(*) FROM post_likes WHERE post_id = ?) WHERE id = ?', [id, id]);
  // Возвращаем реальное состояние БД, а не просто желаемое состояние из запроса.
  const updated = await get(`SELECT p.likes,
    EXISTS(SELECT 1 FROM post_likes WHERE post_id = p.id AND visitor_id = ?) AS liked
    FROM posts p WHERE p.id = ?`, [req.visitorId, id]);
  res.set('Cache-Control', 'no-store');
  res.json({ liked: Boolean(updated.liked), likes: updated.likes, changed: changed.changes > 0 });
}));

// DELETE /api/posts/:id — автор может удалить свою публикацию (доп. ПР8).
app.delete('/api/posts/:id', route(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Неверный ID' });
  const deleted = await run('DELETE FROM posts WHERE id = ? AND owner_token = ?', [id, req.visitorId]);
  if (!deleted.changes) return res.status(403).json({ error: 'Удалять можно только свои публикации' });
  res.json({ ok: true, deletedId: id });
}));

app.use('/api', (error, req, res, next) => {
  console.error('Ошибка API:', error);
  res.status(error.status || 500).json({ error: 'Ошибка сервера. Попробуйте позже.' });
});

initializeDatabase().then(() => {
  app.listen(PORT, () => console.log(`Сайт и API: http://localhost:${PORT}`));
}).catch(error => {
  console.error('Ошибка запуска базы данных:', error);
  process.exitCode = 1;
});
