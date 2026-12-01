// Регрессионный тест ПР4: один и тот же лайк ставится и снимается.
// Для проверки интерфейса не нужны npm-пакеты и база данных.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element {
  constructor(tagName = 'div') {
    this.tagName = tagName;
    this.children = [];
    this.listeners = {};
    this.attrs = {};
    this.disabled = false;
    this.textContent = '';
    this.value = '';
    const classes = new Set();
    this.classList = {
      add: x => classes.add(x),
      toggle: (x, on) => on ? classes.add(x) : classes.delete(x)
    };
  }
  replaceChildren(...children) { this.children = children; }
  append(...children) { this.children.push(...children); }
  addEventListener(event, callback) { this.listeners[event] = callback; }
  setAttribute(name, value) { this.attrs[name] = value; }
  getAttribute(name) { return this.attrs[name] ?? null; }
  querySelector() { return new Element('button'); }
  reset() {}
}

async function setup(mode) {
  const storage = new Map();
  const elements = {};
  const posts = [{ id: 1, title: 'Пробный материал', text: 'Текст пробной статьи, достаточно длинный для карточки.', tags: '#ЕГЭ', date: 'Сегодня', likes: 0, liked: false }];
  const patches = [];
  for (const id of ['postsContainer', 'searchInput', 'addArticleForm', 'form-message', 'storage-mode']) elements[id] = new Element();
  const fetch = async (url, opts = {}) => {
    if (mode === 'local') throw Error('API unavailable');
    if (url === '/api/posts') {
      return { ok: true, headers: { get: () => 'application/json' }, json: async () => posts.map(p => ({ ...p })) };
    }
    if (url === '/api/posts/1/like') {
      const liked = JSON.parse(opts.body).liked;
      patches.push(liked);
      posts[0].liked = liked;
      posts[0].likes = liked ? 1 : 0;
      return { ok: true, headers: { get: () => 'application/json' }, json: async () => ({ liked, likes: posts[0].likes }) };
    }
    throw Error('unexpected URL ' + url);
  };
  const context = {
    document: {
      getElementById: id => elements[id] ||= new Element(),
      createElement: tag => new Element(tag)
    },
    fetch, console: { ...console, info: () => {} },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    },
    Date, Set, String, Number, Math, Array, JSON,
    confirm: () => true
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/articles.js'), 'utf8'), context);
  await new Promise(resolve => setImmediate(resolve));
  const button = () => elements.postsContainer.children[0].children.at(-1).children[1].children[0];
  return { button, storage, patches, elements };
}

for (const mode of ['local', 'server']) {
  test(`кнопка лайка: поставить → убрать → поставить (${mode})`, async () => {
    const app = await setup(mode);
    const like = app.button();
    assert.match(like.textContent, /Нравится \(0\)/);
    assert.equal(like.getAttribute('aria-pressed'), 'false');
    await like.listeners.click();
    assert.match(like.textContent, /Убрать лайк \(1\)/);
    assert.equal(like.getAttribute('aria-pressed'), 'true');
    assert.equal(like.disabled, false);
    await like.listeners.click();
    assert.match(like.textContent, /Нравится \(0\)/);
    assert.equal(like.getAttribute('aria-pressed'), 'false');
    await like.listeners.click();
    assert.match(like.textContent, /Убрать лайк \(1\)/);
    if (mode === 'server') assert.deepEqual(app.patches, [true, false, true]);
    else {
      assert.deepEqual(JSON.parse(app.storage.get('ege-game-liked-v2')), ['1']);
      assert.equal(JSON.parse(app.storage.get('ege-game-articles-v2'))[0].likes, 1);
    }
  });
}
