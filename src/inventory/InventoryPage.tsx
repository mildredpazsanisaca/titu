import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { today } from '../lib/layout';
import { errorMessage } from '../pages/errorMessage';
import { buildKardex, isEntry, MOVEMENT_LABEL, stockOf, toCsv, type StockLine } from './kardex';
import { ProductImage } from './ProductImage';
import { loadSampleInventory } from './sample';
import type { InventoryRepo, Movement, MovementType, Product } from './types';
import './inventory.css';

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const amount = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 });

type Data = { products: Product[]; movements: Movement[] };
type Run = (action: () => Promise<void>) => Promise<boolean>;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="inv-field"><span>{label}</span>{children}</label>;
}

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim();

function ProductForm({ repo, run, busy }: { repo: InventoryRepo; run: Run; busy: boolean }) {
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const saved = await run(() => repo.addProduct({
      sku: text(form, 'sku'),
      name: text(form, 'name'),
      category: text(form, 'category'),
      unit: text(form, 'unit') || 'pza',
      min_stock: Number(form.get('min_stock') || 0),
    }));
    if (saved) element.reset();
  };
  return (
    <details className="inv-panel">
      <summary>Nuevo producto</summary>
      <form className="inv-form" onSubmit={submit}>
        <Field label="Código"><input className="input" name="sku" required maxLength={40} pattern=".*\S.*" /></Field>
        <Field label="Producto"><input className="input" name="name" required maxLength={120} pattern=".*\S.*" /></Field>
        <Field label="Sección"><input className="input" name="category" maxLength={60} placeholder="Cereales" /></Field>
        <Field label="Unidad"><input className="input" name="unit" maxLength={12} defaultValue="pza" /></Field>
        <Field label="Mínimo"><input className="input" name="min_stock" type="number" min="0" max="1000000000" step="0.001" defaultValue="0" /></Field>
        <button className="btn btn-primary" disabled={busy}>Guardar producto</button>
      </form>
    </details>
  );
}

function MovementForm({ repo, run, busy, line }: { repo: InventoryRepo; run: Run; busy: boolean; line: StockLine }) {
  const [type, setType] = useState<MovementType>('entrada');
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const saved = await run(() => repo.addMovement({
      product_id: line.product.id,
      moved_on: text(form, 'moved_on'),
      type,
      quantity: Number(form.get('quantity')),
      unit_cost: type === 'entrada' ? Number(form.get('unit_cost')) : null,
      reference: text(form, 'reference'),
    }));
    if (saved) element.reset();
  };

  // Conteo cíclico: la diferencia contra el sistema se registra como ajuste.
  const count = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    const counted = Number(new FormData(element).get('counted'));
    const difference = Math.round((counted - line.quantity) * 1000) / 1000;
    if (difference === 0) {
      window.alert('El conteo coincide con el sistema. No se necesita ajuste.');
      return;
    }
    if (!window.confirm(`Sistema: ${line.quantity}. Conteo: ${counted}. ¿Registrar ajuste de ${difference}?`)) return;
    const saved = await run(() => repo.addMovement({
      product_id: line.product.id,
      moved_on: today(),
      type: difference > 0 ? 'ajuste_entrada' : 'ajuste_salida',
      quantity: Math.abs(difference),
      unit_cost: null,
      reference: 'Inventario cíclico',
    }));
    if (saved) element.reset();
  };

  return (
    <>
      <form className="inv-form" onSubmit={submit}>
        <Field label="Movimiento">
          <select className="input" value={type} onChange={event => setType(event.target.value as MovementType)}>
            {Object.entries(MOVEMENT_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <Field label="Fecha"><input className="input" name="moved_on" type="date" required defaultValue={today()} max={today()} /></Field>
        <Field label="Cantidad"><input className="input" name="quantity" type="number" required min="0.001" max="1000000000" step="0.001" /></Field>
        {type === 'entrada' && (
          <Field label="Costo unitario"><input className="input" name="unit_cost" type="number" required min="0" max="1000000000" step="0.0001" /></Field>
        )}
        <Field label="Referencia"><input className="input" name="reference" maxLength={120} placeholder="Factura, remisión…" /></Field>
        <button className="btn btn-primary" disabled={busy}>Registrar</button>
      </form>
      <form className="inv-form" onSubmit={count}>
        <Field label="Inventario cíclico: cantidad contada">
          <input className="input" name="counted" type="number" required min="0" max="1000000000" step="0.001" />
        </Field>
        <button className="btn" disabled={busy}>Comparar y ajustar</button>
      </form>
    </>
  );
}

function download(line: StockLine, movements: Movement[]) {
  const rows = buildKardex(movements).map(row => [
    row.movement.moved_on, MOVEMENT_LABEL[row.movement.type], row.movement.reference,
    row.entryQty, row.entryValue, row.exitQty, row.exitValue,
    row.balanceQty, row.averageCost.toFixed(4), row.balanceValue,
  ]);
  const header = ['Fecha', 'Movimiento', 'Referencia', 'Entrada', 'Valor entrada', 'Salida', 'Valor salida',
    'Saldo', 'Costo promedio', 'Valor saldo'];
  // El BOM hace que Excel lea los acentos.
  const url = URL.createObjectURL(new Blob([`﻿${toCsv([header, ...rows])}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `kardex-${line.product.sku.replace(/[^\w-]+/g, '_')}-${today()}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Kardex({ line, movements }: { line: StockLine; movements: Movement[] }) {
  const rows = buildKardex(movements);
  if (rows.length === 0) return <p>Sin movimientos. Registra la primera entrada.</p>;
  return (
    <>
      <button type="button" className="btn" onClick={() => download(line, movements)}>Descargar kardex (CSV)</button>
      <div className="inv-scroll">
        <table className="inv-table">
          <thead>
            <tr>
              <th>Fecha</th><th>Movimiento</th><th>Referencia</th><th>Entrada</th><th>Salida</th>
              <th>Costo unit.</th><th>Saldo</th><th>Costo prom.</th><th>Valor saldo</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.movement.id}>
                <td>{row.movement.moved_on.split('-').reverse().join('/')}</td>
                <td className={isEntry(row.movement.type) ? 'inv-in' : 'inv-out'}>{MOVEMENT_LABEL[row.movement.type]}</td>
                <td>{row.movement.reference}</td>
                <td className="inv-num">{row.entryQty ? amount.format(row.entryQty) : ''}</td>
                <td className="inv-num">{row.exitQty ? amount.format(row.exitQty) : ''}</td>
                <td className="inv-num">{money.format(row.unitCost)}</td>
                <td className="inv-num">{amount.format(row.balanceQty)}</td>
                <td className="inv-num">{money.format(row.averageCost)}</td>
                <td className="inv-num">{money.format(row.balanceValue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function InventoryPage({ repo, account }: { repo: InventoryRepo; account?: ReactNode }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const refresh = useCallback(async () => setData(await repo.load()), [repo]);

  useEffect(() => {
    refresh().catch((reason: unknown) => setError(errorMessage(reason)));
  }, [refresh]);

  const run: Run = async action => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await refresh();
      return true;
    } catch (reason) {
      setError(errorMessage(reason));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const stock = useMemo(() => (data ? stockOf(data.products, data.movements) : []), [data]);
  const query = search.trim().toLowerCase();
  const visible = stock.filter(({ product }) =>
    `${product.sku} ${product.name} ${product.category}`.toLowerCase().includes(query));
  const selected = stock.find(line => line.product.id === selectedId);

  return (
    <main className="list-page inv-page">
      <header className="list-header">
        <h1>TiTu · Inventario</h1>
        {account}
      </header>

      {error && <p className="page-error" role="alert">{error}</p>}

      {!data ? (
        <div className="page-state" role="status">
          {error ? <button type="button" className="btn" onClick={() => void run(async () => {})}>Reintentar</button> : 'Cargando inventario…'}
        </div>
      ) : (
        <>
          <p className="inv-summary">
            <span><strong>{stock.length}</strong> productos</span>
            <span><strong>{stock.filter(line => line.low).length}</strong> en mínimo o menos</span>
            <span>Valor del inventario: <strong>{money.format(stock.reduce((sum, line) => sum + line.value, 0))}</strong></span>
          </p>

          <ProductForm repo={repo} run={run} busy={busy} />

          {stock.length === 0 ? (
            <div className="page-state">
              <p>Aún no hay productos.</p>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run(() => loadSampleInventory(repo))}>
                Cargar productos de ejemplo
              </button>
            </div>
          ) : (
            <>
              <input className="input" type="search" value={search} onChange={event => setSearch(event.target.value)}
                placeholder="Buscar por código, producto o sección" aria-label="Buscar productos" />
              <div className="inv-scroll">
                <table className="inv-table">
                  <thead>
                    <tr><th>Foto</th><th>Código</th><th>Producto</th><th>Sección</th><th>Existencia</th><th>Mínimo</th><th>Costo prom.</th><th>Valor</th><th></th></tr>
                  </thead>
                  <tbody>
                    {visible.map(line => (
                      <tr key={line.product.id} className={line.product.id === selectedId ? 'inv-selected' : undefined}>
                        <td><ProductImage product={line.product} /></td>
                        <td>{line.product.sku}</td>
                        <td>{line.product.name}</td>
                        <td>{line.product.category}</td>
                        <td className="inv-num">
                          {amount.format(line.quantity)} {line.product.unit}
                          {line.low && <span className="inv-low">Resurtir</span>}
                        </td>
                        <td className="inv-num">{amount.format(line.product.min_stock)}</td>
                        <td className="inv-num">{money.format(line.averageCost)}</td>
                        <td className="inv-num">{money.format(line.value)}</td>
                        <td>
                          <button type="button" className="btn" aria-pressed={line.product.id === selectedId}
                            aria-label={`Ver kardex de ${line.product.name}`} onClick={() => setSelectedId(line.product.id)}>
                            Kardex
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {selected && (
            <section className="inv-panel" key={selected.product.id}>
              <div className="inv-title">
                <ProductImage product={selected.product} large />
                <h2>Kardex · {selected.product.name} ({selected.product.sku})</h2>
              </div>
              <p>Método: costo promedio ponderado. Los movimientos no se borran; se corrigen con un ajuste.</p>
              <MovementForm repo={repo} run={run} busy={busy} line={selected} />
              <Kardex line={selected} movements={data.movements.filter(m => m.product_id === selected.product.id)} />
            </section>
          )}
        </>
      )}
    </main>
  );
}
