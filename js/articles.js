// ПР4: переключаемые лайки без накрутки, сворачивание текста.
// ПР5: динамические публикации и живой поиск.
// ПР7: форма публикации, валидация, localStorage для статической версии.
// ПР9–10: async/await + Fetch API + сохранение в SQLite на Express-сервере.

const initialArticles = [
  {
    id: 1,
    title: 'Что такое выигрышная стратегия?',
    date: 'Учебная публикация',
    text: 'Выигрышная стратегия позволяет добиться победы независимо от действий соперника. В задачах ЕГЭ важно различать ход, на котором можно выиграть, и условие «при любом ходе противника». Если существует хотя бы один выгодный ход, достаточно выбрать его. Если рассматриваются все ответы соперника, необходимо проверить каждый возможный ответ.',
    tags: '#стратегия #победа #ЕГЭ',
    likes: 0
  },
  {
    id: 2,
    title: 'Как устроена игра с кучами камней?',
    date: 'Учебная публикация',
    text: 'В задачах с кучами камней позиция задаётся одним числом S или парой (a, b). После каждого разрешённого действия получается новая позиция. Игра заканчивается при выполнении условия из задачи: например, когда сумма или произведение камней достигает порога. Все допустимые ходы нужно выписать из условия.',
    tags: '#кучи #ходы #правила',
    likes: 0
  },
  {
    id: 3,
    title: 'Рекурсия на Python: any() и all()',
    date: 'Учебная публикация',
    text: 'Рекурсивная функция перебирает возможные игровые позиции. any() возвращает True, когда хотя бы один вариант подходит. all() возвращает True, только когда подходят все варианты. В решении игр с оптимальной стратегией выбор между этими функциями зависит от того, кто делает ход и какое условие требуется доказать.',
    tags: '#Python #рекурсия #any #all',
    likes: 0
  }
];

const POSTS_KEY = 'ege-game-articles-v2';
const LIKES_KEY = 'ege-game-liked-v2';
const postsContainer = document.getElementById('postsContainer');
const searchInput = document.getElementById('searchInput');
const form = document.getElementById('addArticleForm');
const formMessage = document.getElementById('form-message');
const modeNotice = document.getElementById('storage-mode');
const expandedArticles = new Set();
let allArticles = [];
let dataMode = 'loading'; // 'server' или 'local'
let likedIds = new Set();

function readJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}
function saveLocal() {
  try {
    localStorage.setItem(POSTS_KEY, JSON.stringify(allArticles));
    localStorage.setItem(LIKES_KEY, JSON.stringify([...likedIds]));
    return true;
  } catch {
    formMessage.textContent = 'Браузер запретил сохранение. Проверьте настройки localStorage.';
    return false;
  }
}
function useLocalData() {
  dataMode = 'local';
  const stored = readJson(POSTS_KEY, null);
  allArticles = Array.isArray(stored) ? stored : initialArticles.map(x => ({ ...x }));
  const liked = readJson(LIKES_KEY, []);
  likedIds = new Set(Array.isArray(liked) ? liked.map(String) : []);
  modeNotice.textContent = 'Режим GitHub Pages / Live Server: статьи и лайки сохраняются только в вашем браузере. Нажмите на сердечко ещё раз, чтобы снять свой лайк.';
  renderFiltered();
}

// ПР9–10: загружаем статьи с Express. На GitHub Pages API нет — используем localStorage.
async function loadArticlesFromServer() {
  try {
    const response = await fetch('/api/posts', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'same-origin'
    });
    if (!response.ok || !(response.headers.get('content-type') || '').includes('application/json')) {
      throw new Error('Сервер API недоступен');
    }
    const posts = await response.json();
    if (!Array.isArray(posts)) throw new Error('Неверный формат API');
    dataMode = 'server';
    allArticles = posts;
    modeNotice.textContent = 'Серверный режим: общие публикации и лайки хранятся в SQLite. Лайк можно поставить и снять; в SQLite учитывается не больше одного активного лайка от браузера.';
    renderFiltered();
  } catch (error) {
    console.info('Работа без серверного API:', error.message);
    useLocalData();
  }
}

function filteredArticles() {
  const query = searchInput.value.trim().toLocaleLowerCase('ru');
  if (!query) return allArticles;
  return allArticles.filter(article =>
    [article.title, article.text, Array.isArray(article.tags) ? article.tags.join(' ') : article.tags]
      .some(value => String(value || '').toLocaleLowerCase('ru').includes(query))
  );
}

// ПР5: все карточки создаются JavaScript. Пользовательский текст — через textContent,
// чтобы нельзя было добавить в публикацию исполняемый HTML/JS.
function renderArticles(articles) {
  postsContainer.replaceChildren();
  if (!articles.length) {
    const empty = document.createElement('p');
    empty.className = 'no-results';
    empty.textContent = 'Ничего не найдено. Попробуйте другое слово.';
    postsContainer.append(empty);
    return;
  }

  for (const article of articles) {
    const card = document.createElement('article');
    card.className = 'publication-card';

    const heading = document.createElement('h3');
    heading.textContent = article.title;
    const meta = document.createElement('p');
    meta.className = 'publication-meta';
    meta.textContent = article.date;
    const body = document.createElement('p');
    body.className = 'publication-text';
    body.textContent = article.text;
    if (!expandedArticles.has(article.id)) body.classList.add('short');
    const readMore = document.createElement('button');
    readMore.className = 'read-more-btn';
    readMore.type = 'button';
    readMore.textContent = expandedArticles.has(article.id) ? 'Свернуть' : 'Читать далее';
    readMore.addEventListener('click', () => {
      if (expandedArticles.has(article.id)) expandedArticles.delete(article.id);
      else expandedArticles.add(article.id);
      body.classList.toggle('short');
      readMore.textContent = expandedArticles.has(article.id) ? 'Свернуть' : 'Читать далее';
    });

    const footer = document.createElement('div');
    footer.className = 'publication-footer';
    const tags = document.createElement('span');
    tags.className = 'publication-tags';
    tags.textContent = Array.isArray(article.tags)
      ? article.tags.map(tag => '#' + tag.replace(/^#/, '')).join(' ')
      : String(article.tags || '#ЕГЭ');
    const actions = document.createElement('div');
    actions.className = 'publication-actions';

    // ПР4 + ПР9: один переключатель «нравится / убрать лайк».
    // Важно: состояние читаем из самой кнопки при КАЖДОМ нажатии,
    // а не из переменной, которая могла устареть после первого клика.
    const like = document.createElement('button');
    like.className = 'like-btn';
    like.type = 'button';

    function updateLikeButton() {
      const liked = dataMode === 'server'
        ? Boolean(article.liked)
        : likedIds.has(String(article.id));
      const count = Math.max(0, Number(article.likes) || 0);
      like.classList.toggle('liked', liked);
      like.setAttribute('aria-pressed', String(liked));
      like.setAttribute('aria-label', `${liked ? 'Убрать лайк с' : 'Поставить лайк'} публикации «${article.title}»`);
      like.textContent = `${liked ? '♥ Убрать лайк' : '♡ Нравится'} (${count})`;
    }

    updateLikeButton();
    like.addEventListener('click', async () => {
      // Не допускаем параллельных запросов от серии быстрых нажатий.
      if (like.disabled) return;
      like.disabled = true;
      const nextLiked = like.getAttribute('aria-pressed') !== 'true';

      try {
        if (dataMode === 'server') {
          const response = await fetch(`/api/posts/${article.id}/like`, {
            method: 'PATCH',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ liked: nextLiked })
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || `Ошибка HTTP ${response.status}`);
          article.liked = Boolean(result.liked);
          article.likes = Number(result.likes);
        } else {
          if (nextLiked) likedIds.add(String(article.id));
          else likedIds.delete(String(article.id));
          article.likes = Math.max(0, Number(article.likes || 0) + (nextLiked ? 1 : -1));
          saveLocal();
        }
        // Меняем кнопку на месте, не пересоздавая карточку и обработчик.
        updateLikeButton();
      } catch (error) {
        modeNotice.textContent = `Не удалось изменить лайк: ${error.message}. Если открыт localhost:3000, перезапустите npm.cmd start и обновите страницу Ctrl + Shift + R.`;
      } finally {
        like.disabled = false;
      }
    });
    actions.append(like);

    // Дополнительное задание ПР8: можно удалить только свою публикацию.
    if (article.is_owner) {
      const remove = document.createElement('button');
      remove.className = 'delete-post-btn';
      remove.type = 'button';
      remove.textContent = 'Удалить свою статью';
      remove.addEventListener('click', async () => {
        if (!confirm('Удалить эту публикацию?')) return;
        remove.disabled = true;
        try {
          if (dataMode === 'server') {
            const response = await fetch(`/api/posts/${article.id}`, { method: 'DELETE' });
            if (!response.ok) throw new Error('Сервер не разрешил удалить публикацию');
          }
          allArticles = allArticles.filter(item => item.id !== article.id);
          if (dataMode === 'local') saveLocal();
          renderFiltered();
        } catch (error) {
          remove.disabled = false;
          modeNotice.textContent = error.message;
        }
      });
      actions.append(remove);
    }
    footer.append(tags, actions);
    card.append(heading, meta, body, readMore, footer);
    postsContainer.append(card);
  }
}

function renderFiltered() { renderArticles(filteredArticles()); }
searchInput.addEventListener('input', renderFiltered);

// ПР7: форму отправляем без перезагрузки страницы.
form.addEventListener('submit', async event => {
  event.preventDefault();
  const title = document.getElementById('postTitle').value.trim();
  const text = document.getElementById('postText').value.trim();
  const tags = document.getElementById('postTags').value.trim() || '#ЕГЭ';
  const submitButton = form.querySelector('button[type="submit"]');
  if (title.length < 5 || title.length > 120 || text.length < 20 || text.length > 5000 || tags.length > 200) {
    formMessage.textContent = 'Заголовок: от 5 до 120 символов; текст: от 20 до 5000; теги: до 200.';
    return;
  }
  submitButton.disabled = true;
  formMessage.textContent = 'Сохраняем публикацию…';
  try {
    let created;
    if (dataMode === 'server') {
      const response = await fetch('/api/posts', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, text, tags })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Ошибка сервера');
      created = result;
    } else {
      const now = new Date();
      created = {
        id: Date.now() + Math.floor(Math.random() * 1000), title, text, tags,
        date: now.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }),
        isoDate: now.toISOString().slice(0, 10), likes: 0, is_owner: 1
      };
    }
    allArticles.unshift(created);
    if (dataMode === 'local') saveLocal();
    form.reset();
    searchInput.value = '';
    renderFiltered();
    formMessage.textContent = '✓ Публикация добавлена! Она появилась первой в ленте.';
  } catch (error) {
    formMessage.textContent = 'Не удалось опубликовать: ' + error.message;
  } finally {
    submitButton.disabled = false;
  }
});

loadArticlesFromServer();
