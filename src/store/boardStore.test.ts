import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FRAME } from '../lib/layout';
import { useBoardStore } from './boardStore';
import { FakeRepo, makeBoard } from './testUtils';

const store = () => useBoardStore.getState();
const card = (id: string) => store().data!.cards.find(c => c.id === id)!;

let repo: FakeRepo;

beforeEach(async () => {
  vi.useFakeTimers();
  repo = new FakeRepo();
  await store().load(repo, 'b1');
});

afterEach(async () => {
  repo.failOn = null;
  repo.gate = null;
  await store().close();
  await store().flush();
  vi.useRealTimers();
});

describe('movimientos', () => {
  it('mueve a otra lista, apila ambos marcos y celebra una sola vez', () => {
    const before = store().celebration;
    store().moveCardToList('a', 'done');
    expect(card('a')).toMatchObject({ list_id: 'done', position: 0, x: 370, y: FRAME.header });
    expect(card('b')).toMatchObject({ position: 0, y: FRAME.header });
    expect(store().celebration).toBe(before + 1);
    store().moveCardOnCanvas('a', 360, 300);
    expect(store().celebration).toBe(before + 1);
  });

  it('respeta el punto soltado en un marco y ordena por altura', () => {
    store().moveCardOnCanvas('b', 20, 0);
    expect(card('b')).toMatchObject({ list_id: 'todo', x: 20, y: 0, position: 0 });
    expect(card('a').position).toBe(1);
  });

  it('fuera de los marcos deja list_id null sin mover los trazos', () => {
    const stroke = store().data!.strokes[0];
    store().moveCardOnCanvas('a', 2000, 2000);
    expect(card('a')).toMatchObject({ list_id: null, x: 2000, y: 2000 });
    expect(card('b').position).toBe(0);
    expect(store().data!.strokes[0]).toBe(stroke);
  });

  it('arrastrar un marco arrastra sus tarjetas', () => {
    store().moveListOnCanvas('todo', 10, 20);
    expect(card('a')).toMatchObject({ x: 40, y: 76 });
  });

  it('soltar en el mismo orden no crea historial', () => {
    store().moveCardToList('a', 'todo', 0);
    expect(store().canUndo).toBe(false);
  });

  it('añade una tarjeta dentro del marco', () => {
    const id = store().addCard({ list_id: 'todo' });
    expect(card(id)).toMatchObject({ position: 2, x: 30, y: 384 });
  });
});

describe('deshacer y rehacer', () => {
  it('restaura una tarjeta con sus conectores y trazos', () => {
    store().openCard('a');
    store().removeCard('a');
    expect(store().openCardId).toBeNull();
    expect(store().data!.connectors).toHaveLength(0);
    store().undo();
    expect(store().data!.connectors).toHaveLength(1);
    expect(store().data!.strokes).toHaveLength(1);
    store().redo();
    expect(store().data!.cards.map(c => c.id)).toEqual(['b']);
  });

  it('fusiona ediciones seguidas de la misma clave', () => {
    store().updateCard('a', { title: 'H' });
    vi.advanceTimersByTime(500);
    store().updateCard('a', { title: 'Ho' });
    vi.advanceTimersByTime(900);
    store().updateCard('a', { title: 'Hola' });
    store().undo();
    expect(card('a').title).toBe('Ho');
    store().undo();
    expect(card('a').title).toBe('a');
    expect(store().canUndo).toBe(false);
  });

  it('cierra la tarjeta abierta si deshacer la elimina', () => {
    const id = store().addCard();
    store().openCard(id);
    store().undo();
    expect(store().openCardId).toBeNull();
  });

  it('limita la pila a 100 pasos', () => {
    for (let i = 1; i <= 105; i++) store().moveCardOnCanvas('a', 2000 + i, 0);
    let steps = 0;
    while (store().canUndo) {
      store().undo();
      steps++;
    }
    expect(steps).toBe(100);
  });

  it('tras guardar un borrado, deshacer reinserta en orden de claves foráneas', async () => {
    store().removeList('todo');
    store().removeCard('a');
    await store().flush();
    repo.calls = [];
    store().undo();
    store().undo();
    await store().flush();
    expect(repo.calls.map(c => c.split(' ').slice(0, 2).join(' '))).toEqual([
      'upsert lists',
      'upsert cards',
      'upsert connectors',
      'upsert strokes',
    ]);
  });
});

describe('guardado', () => {
  it('agrupa con retardo y borra después de insertar', async () => {
    store().removeCard('a');
    expect(store().saveState).toBe('saving');
    expect(repo.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(600);
    expect(repo.calls).toEqual(['upsert cards b', 'remove connectors k1', 'remove strokes s1', 'remove cards a']);
    expect(store().saveState).toBe('saved');
  });

  it('si falla conserva los cambios y flush reintenta', async () => {
    repo.failOn = 'upsert cards';
    store().updateCard('a', { title: 'nuevo' });
    await store().flush();
    expect(store().saveState).toBe('error');
    expect(card('a').title).toBe('nuevo');
    repo.failOn = null;
    await store().flush();
    expect(repo.calls).toEqual(['upsert cards a']);
    expect(store().saveState).toBe('saved');
  });

  it('borra una fila cuyo envío falló y luego se deshizo', async () => {
    repo.failOn = 'upsert cards';
    const id = store().addCard();
    await store().flush();
    repo.failOn = null;
    store().undo();
    await store().flush();
    expect(repo.calls).toEqual([`remove cards ${id}`]);
  });

  it('no solapa guardados ni pierde cambios hechos mientras guarda', async () => {
    let release = () => {};
    repo.gate = new Promise<void>(resolve => (release = resolve));
    store().updateCard('a', { title: 'uno' });
    const first = store().flush();
    await vi.advanceTimersByTimeAsync(0);
    store().updateCard('b', { title: 'dos' });
    const second = store().flush();
    release();
    await Promise.all([first, second]);
    expect(repo.maxActive).toBe(1);
    expect(repo.calls).toEqual(['upsert cards a', 'upsert cards b']);
  });

  it('el nombre se guarda aparte y fuera del historial', async () => {
    store().renameBoard('Otro');
    expect(store().canUndo).toBe(false);
    await vi.advanceTimersByTimeAsync(600);
    expect(repo.calls).toEqual(['rename Otro']);
  });

  it('close guarda lo pendiente y limpia', async () => {
    store().updateCard('a', { title: 'fin' });
    await store().close();
    expect(repo.calls).toEqual(['upsert cards a']);
    expect(store().data).toBeNull();
  });

  it('recupera los cambios sin guardar al reabrir el tablero', async () => {
    repo.failOn = 'upsert cards';
    store().updateCard('a', { title: 'local' });
    await store().close();
    await store().load(repo, 'b1');
    expect(card('a').title).toBe('local');
    expect(store().saveState).toBe('error');
  });
});

describe('carga', () => {
  it('ignora una respuesta obsoleta', async () => {
    const slow = new FakeRepo(makeBoard('viejo'));
    let resolve = () => {};
    slow.loadBoard = () => new Promise(done => (resolve = () => done(slow.data)));
    const stale = store().load(slow, 'viejo');
    await vi.advanceTimersByTimeAsync(0);
    await store().load(repo, 'b1');
    resolve();
    await stale;
    expect(store().data!.board.id).toBe('b1');
  });

  it('close descarta la carga en curso', async () => {
    const pending = store().load(repo, 'b1');
    await store().close();
    await pending;
    expect(store().status).toBe('idle');
    expect(store().data).toBeNull();
  });
});
