import { useState, type FormEvent } from 'react';
import { useBoardStore } from '../store/boardStore';

export function AddList() {
  const addList = useBoardStore(s => s.addList);
  const [title, setTitle] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    addList({ title: title.trim() });
    setTitle('');
  };

  return (
    <form className="kanban-form kanban-add-list" onSubmit={submit}>
      <input
        className="input"
        value={title}
        placeholder="Nombre de la lista"
        aria-label="Nombre de la nueva lista"
        onChange={event => setTitle(event.target.value)}
      />
      <button type="submit" className="btn btn-primary" disabled={!title.trim()}>+ Añadir lista</button>
    </form>
  );
}
