// ПР9: SQL и SQLite. Все SQL-запросы собраны в одном файле.
// Данные хранятся на сервере и сохраняются после его перезапуска.
const fs = require('node:fs');
const path = require('node:path');
const sqlite3 = require('sqlite3').verbose();

const dataDir = process.env.EGE_DATA_DIR ? path.resolve(process.env.EGE_DATA_DIR) : path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new sqlite3.Database(path.join(dataDir, 'blog.db'));

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (error) {
      if (error) reject(error);
      else resolve({ changes: this.changes, lastID: this.lastID });
    });
  });
}
function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => error ? reject(error) : resolve(row));
  });
}
function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows));
  });
}

const samplePosts = [
  {
    title: 'Что такое выигрышная стратегия?',
    text: 'Выигрышная стратегия позволяет добиться победы независимо от действий соперника. В задачах ЕГЭ важно различать ход, на котором можно выиграть, и условие «при любом ходе противника». Если существует хотя бы один выгодный ход, достаточно выбрать его. Если рассматриваются все ответы соперника, необходимо проверить каждый возможный ответ.',
    tags: '#стратегия #победа #ЕГЭ'
  },
  {
    title: 'Как устроена игра с кучами камней?',
    text: 'В задачах с кучами камней позиция задаётся одним числом S или парой (a, b). После каждого разрешённого действия получается новая позиция. Игра заканчивается при выполнении условия из задачи: например, когда сумма или произведение камней достигает порога. Все допустимые ходы нужно выписать из условия.',
    tags: '#кучи #ходы #правила'
  },
  {
    title: 'Рекурсия на Python: any() и all()',
    text: 'Рекурсивная функция перебирает возможные игровые позиции. any() возвращает True, когда хотя бы один вариант подходит. all() возвращает True, только когда подходят все варианты. В решении игр с оптимальной стратегией выбор между этими функциями зависит от того, кто делает ход и какое условие требуется доказать.',
    tags: '#Python #рекурсия #any #all'
  }
];

async function initializeDatabase() {
  await run('PRAGMA foreign_keys = ON');
  await run('PRAGMA busy_timeout = 5000');
  await run('PRAGMA journal_mode = WAL');
  await run(`CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    isoDate TEXT NOT NULL,
    text TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '#ЕГЭ',
    likes INTEGER NOT NULL DEFAULT 0,
    owner_token TEXT
  )`);
  // Одна пара «публикация + посетитель» — один лайк.
  await run(`CREATE TABLE IF NOT EXISTS post_likes (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    visitor_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (post_id, visitor_id)
  )`);
  const { count } = await get('SELECT COUNT(*) AS count FROM posts');
  if (count === 0) {
    for (const post of samplePosts) {
      await run('INSERT INTO posts (title, date, isoDate, text, tags) VALUES (?, ?, ?, ?, ?)',
        [post.title, 'Учебная публикация', '2026-10-31', post.text, post.tags]);
    }
  }
}

module.exports = { db, run, get, all, initializeDatabase };
