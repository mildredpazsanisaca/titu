const STORAGE_KEY = 'kanban-board-v1';

const boardEl = document.querySelector('#board');
const searchEl = document.querySelector('#search');
const noticeEl = document.querySelector('#notice');
const dialog = document.querySelector('#card-dialog');
const form = document.querySelector('#card-form');
const importFile = document.querySelector('#import-file');

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const defaultBoard = () => ({
  lists: ['Por hacer', 'En progreso', 'Hecho'].map(title => ({ id: newId(), title, cards: [] })),
});

const isValidBoard = data =>
  Array.isArray(data?.lists) &&
  data.lists.every(list =>
    typeof list?.id === 'string' &&
    typeof list.title === 'string' &&
    Array.isArray(list.cards) &&
    list.cards.every(card => typeof card?.id === 'string' && typeof card.title === 'string'));

function notify(message) {
  noticeEl.textContent = message;
  noticeEl.hidden = false;
}

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return defaultBoard();
    const data = JSON.parse(raw);
    if (isValidBoard(data)) return data;
  } catch {
    // Se informa abajo.
  }
  // Conserva los datos ilegibles antes de que se sobrescriban.
  try {
    if (raw !== null) localStorage.setItem(`${STORAGE_KEY}-respaldo`, raw);
  } catch {
    // Sin almacenamiento disponible.
  }
  notify('No se pudo leer el tablero guardado. Se muestra uno nuevo.');
  return defaultBoard();
}

let board = load();
let editing = null; // id de la tarjeta abierta en el diálogo
let draggedId = null;

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(board));
  } catch {
    notify('El navegador no permite guardar. Exporta una copia para no perder los cambios.');
  }
}

function commit() {
  save();
  render();
}

function findCard(id) {
  for (const list of board.lists) {
    const index = list.cards.findIndex(card => card.id === id);
    if (index !== -1) return { list, index, card: list.cards[index] };
  }
  return null;
}

// Mueve una tarjeta a una lista, antes de beforeId (o al final si es null).
function moveCard(id, listId, beforeId) {
  const found = findCard(id);
  const target = board.lists.find(list => list.id === listId);
  if (!found || !target || id === beforeId) return;
  found.list.cards.splice(found.index, 1);
  const position = target.cards.findIndex(card => card.id === beforeId);
  target.cards.splice(position === -1 ? target.cards.length : position, 0, found.card);
  commit();
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function today() {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function renderCard(card, list) {
  const button = el('button', { type: 'button', className: 'card', draggable: true });
  button.dataset.id = card.id;

  if (card.label) {
    const option = [...form.elements.label.options].find(o => o.value === card.label);
    if (option) button.append(el('span', { className: `tag ${card.label}`, textContent: option.text }));
  }
  button.append(el('span', { className: 'card-title', textContent: card.title }));

  if (card.due) {
    const [year, month, day] = card.due.split('-');
    const overdue = card.due < today() && list !== board.lists.at(-1);
    button.append(el('span', {
      className: overdue ? 'meta overdue' : 'meta',
      textContent: `${overdue ? 'Vencida' : 'Vence'}: ${day}/${month}/${year}`,
    }));
  }
  if (card.description) button.append(el('span', { className: 'meta', textContent: '☰ Con descripción' }));

  button.addEventListener('click', () => openCard(card.id));
  button.addEventListener('dragstart', event => {
    draggedId = card.id;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', card.id);
    button.classList.add('dragging');
  });
  button.addEventListener('dragend', () => {
    draggedId = null;
    button.classList.remove('dragging');
  });
  return el('li', {}, button);
}

function renderList(list) {
  const query = searchEl.value.trim().toLowerCase();
  const visible = list.cards.filter(card =>
    `${card.title} ${card.description ?? ''}`.toLowerCase().includes(query));

  const title = el('input', { className: 'list-title', value: list.title, ariaLabel: 'Nombre de la lista' });
  title.addEventListener('change', () => {
    list.title = title.value.trim() || list.title;
    commit();
  });
  title.addEventListener('keydown', event => {
    if (event.key === 'Enter') title.blur();
  });

  const remove = el('button', { type: 'button', className: 'icon', textContent: '✕', ariaLabel: `Eliminar lista ${list.title}` });
  remove.addEventListener('click', () => {
    const count = list.cards.length;
    if (count && !confirm(`¿Eliminar "${list.title}" y sus ${count} tarjeta(s)?`)) return;
    board.lists = board.lists.filter(other => other !== list);
    commit();
  });

  const cards = el('ul', { className: 'cards' }, ...visible.map(card => renderCard(card, list)));

  const input = el('input', { placeholder: 'Nueva tarjeta…', ariaLabel: `Nueva tarjeta en ${list.title}`, maxLength: 200 });
  const addForm = el('form', { className: 'add-card' }, input, el('button', { className: 'primary', textContent: 'Añadir' }));
  addForm.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    list.cards.push({ id: newId(), title: text, description: '', label: '', due: '' });
    searchEl.value = '';
    commit();
    boardEl.querySelector(`[data-list="${CSS.escape(list.id)}"] .add-card input`).focus();
  });

  const section = el('section', { className: 'list' },
    el('div', { className: 'list-header' },
      title,
      el('span', { className: 'count', textContent: list.cards.length }),
      remove),
    cards,
    addForm);
  section.dataset.list = list.id;

  section.addEventListener('dragover', event => {
    if (draggedId) event.preventDefault();
  });
  section.addEventListener('drop', event => {
    if (!draggedId) return;
    event.preventDefault();
    // Primera tarjeta cuyo centro queda por debajo del cursor.
    const next = [...cards.querySelectorAll('.card')].find(node => {
      const box = node.getBoundingClientRect();
      return event.clientY < box.top + box.height / 2;
    });
    const id = draggedId;
    draggedId = null;
    if (next?.dataset.id !== id) moveCard(id, list.id, next?.dataset.id ?? null);
  });
  return section;
}

function render() {
  const scroll = boardEl.scrollLeft;
  const input = el('input', { placeholder: 'Nueva lista…', ariaLabel: 'Nombre de la nueva lista', maxLength: 80 });
  const addList = el('form', { className: 'add-list' }, input, el('button', { textContent: 'Añadir lista' }));
  addList.addEventListener('submit', event => {
    event.preventDefault();
    const title = input.value.trim();
    if (!title) return;
    board.lists.push({ id: newId(), title, cards: [] });
    commit();
  });
  boardEl.replaceChildren(...board.lists.map(renderList), addList);
  boardEl.scrollLeft = scroll;
}

function openCard(id) {
  const found = findCard(id);
  if (!found) return;
  editing = id;
  const { card, list } = found;
  const fields = form.elements;
  fields.list.replaceChildren(...board.lists.map(item => new Option(item.title, item.id)));
  fields.title.value = card.title;
  fields.description.value = card.description ?? '';
  fields.list.value = list.id;
  fields.label.value = card.label ?? '';
  fields.due.value = card.due ?? '';
  dialog.returnValue = '';
  dialog.showModal();
}

dialog.addEventListener('close', () => {
  const found = findCard(editing);
  editing = null;
  if (!found) return;
  const fields = form.elements;

  if (dialog.returnValue === 'delete') {
    if (!confirm(`¿Eliminar la tarjeta "${found.card.title}"?`)) return;
    found.list.cards.splice(found.index, 1);
    commit();
  } else if (dialog.returnValue === 'save') {
    Object.assign(found.card, {
      title: fields.title.value.trim() || found.card.title,
      description: fields.description.value.trim(),
      label: fields.label.value,
      due: fields.due.value,
    });
    if (fields.list.value !== found.list.id) moveCard(found.card.id, fields.list.value, null);
    else commit();
  }
});

// Solo "Guardar" envía el formulario, para que Enter nunca elimine.
for (const button of form.querySelectorAll('button[type="button"]')) {
  button.addEventListener('click', () => dialog.close(button.value));
}

searchEl.addEventListener('input', render);

document.querySelector('#export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(board, null, 2)], { type: 'application/json' }));
  el('a', { href: url, download: `tablero-${today()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

document.querySelector('#import').addEventListener('click', () => importFile.click());

importFile.addEventListener('change', async () => {
  const file = importFile.files[0];
  importFile.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!isValidBoard(data)) throw new Error('formato');
    if (!confirm('Esto reemplazará el tablero actual. ¿Continuar?')) return;
    board = data;
    noticeEl.hidden = true;
    commit();
  } catch {
    notify('El archivo no es una copia válida del tablero.');
  }
});

// Mantiene sincronizadas varias pestañas abiertas.
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY) return;
  board = load();
  render();
});

render();
