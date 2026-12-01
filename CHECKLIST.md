# Чек-лист демонстрации ПР7–ПР10

1. Открыть `index.html` в VS Code: форма `addArticleForm` находится непосредственно перед поиском.
2. Показать `css/style.css`: `.article-form`, `.form-group`, тёмная тема и мобильные медиазапросы.
3. Показать `js/articles.js`: `event.preventDefault()`, `title.length`, `text.length`, объект статьи, `renderArticles`, поиск.
4. Показать `server.js`: `express.static(publicDir)`, `express.json()`, GET/POST/DELETE/PATCH.
5. Запустить `npm start` и открыть `http://localhost:3000/api/posts`.
6. Показать `db.js`: таблица `posts`, таблица `post_likes`, `INSERT`, `SELECT`, `DELETE`, `UPDATE` и уникальный ключ пары `(post_id, visitor_id)`.
7. Добавить публикацию; обновить страницу (F5) — данные сохранились.
8. Перезапустить `npm start`; публикация по-прежнему на месте в SQLite.
9. Поставить лайк, обновить страницу; он не начисляется повторно.
10. Показать `js/articles.js`: асинхронный `fetch` на `/api/posts` и `/api/posts/:id/like`, обработка ошибок.
11. Показать удаление собственной публикации, а также защиту чужих публикаций.
12. При необходимости продемонстрировать GitHub Pages (статический режим, без серверной БД).

### Обновление: лайки и база SQLite
- Нажать на «♡ Нравится» → +1; на «♥ Убрать лайк» → −1, не ниже 0.
- Обновить страницу: состояние лайка сохранено.
- В серверном режиме открыть `http://localhost:3000/api/posts` и показать изменение поля `likes`.
- Открыть SQLite-файл `data/blog.db` и показать таблицы `posts` и `post_likes`.
