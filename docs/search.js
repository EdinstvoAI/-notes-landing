const search = document.querySelector('.search');
const form = search.querySelector('form');
const input = search.querySelector('input');
const results = document.querySelector('#search-results');
const list = results.querySelector('ul');
const empty = results.querySelector('.search-empty');
const status = search.querySelector('[role="status"]');

function normalize(text) {
  return text.toLocaleLowerCase('ru').replaceAll('ё', 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const articles = [...document.querySelectorAll('[data-search]')].map(element => ({
  element,
  title: element.dataset.title,
  titleText: normalize(element.dataset.title),
  keywords: normalize(element.dataset.keywords),
  text: normalize([element.dataset.title, element.dataset.keywords, element.textContent].join(' ')),
}));

function renderResults() {
  const query = normalize(input.value);
  list.replaceChildren();
  results.hidden = !query;
  empty.hidden = true;
  status.textContent = '';
  if (!query) return;

  const words = query.split(' ').filter(word => !['как', 'где', 'что', 'в', 'на', 'и', 'с', 'из', 'для', 'по'].includes(word));
  if (!words.length) {
    status.textContent = 'Уточни запрос, например «первая заметка»';
    empty.hidden = false;
    return;
  }
  const matches = articles
    .filter(article => words.every(word => article.text.includes(word)))
    .map(article => ({
      ...article,
      score: (article.titleText === query ? 100 : 0)
        + words.filter(word => article.titleText.includes(word)).length * 10
        + words.filter(word => article.keywords.includes(word)).length * 3,
    }))
    .sort((a, b) => b.score - a.score);
  status.textContent = matches.length ? `Результатов — ${matches.length}` : 'Ничего не найдено';
  empty.hidden = matches.length > 0;
  for (const article of matches) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = `#${article.element.id}`;
    link.textContent = article.title;
    item.append(link);
    list.append(item);
  }
}

function revealTarget(hash) {
  let id;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    return null;
  }
  const target = document.getElementById(id);
  if (!target) return null;
  let parent = target;
  while (parent) {
    if (parent instanceof HTMLDetailsElement) parent.open = true;
    parent = parent.parentElement;
  }
  return target;
}

input.addEventListener('input', renderResults);
input.addEventListener('search', renderResults);
input.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    input.value = '';
    renderResults();
  }
});
form.addEventListener('submit', event => {
  event.preventDefault();
  renderResults();
  const first = list.querySelector('a');
  if (first) first.click();
});
search.querySelectorAll('[data-query]').forEach(button => {
  button.addEventListener('click', () => {
    input.value = button.dataset.query;
    renderResults();
    input.focus({ preventScroll: true });
  });
});
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
  const target = revealTarget(link.hash);
  if (target) {
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
});
addEventListener('hashchange', () => {
  const target = revealTarget(location.hash);
  if (target) target.scrollIntoView({ behavior: 'instant' });
});
const initialTarget = revealTarget(location.hash);
if (initialTarget) initialTarget.scrollIntoView({ behavior: 'instant' });
search.hidden = false;
