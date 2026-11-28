import { useBoardStore } from '../store/boardStore';
import type { Card, Connector, ID } from '../types';
import { blurActive } from './shared';

function relation(connector: Connector, cardId: ID): string {
  if (connector.kind === 'relates') return 'Relacionada con';
  return connector.source_id === cardId ? 'Bloquea a' : 'Bloqueada por';
}

export function ConnectionsSection({ card }: { card: Card }) {
  const connectors = useBoardStore(s => s.data?.connectors);
  const cards = useBoardStore(s => s.data?.cards);
  const removeConnector = useBoardStore(s => s.removeConnector);
  const openCard = useBoardStore(s => s.openCard);
  const own = (connectors ?? []).filter(c => c.source_id === card.id || c.target_id === card.id);

  return (
    <section className="cm-section">
      <h3>
        Conexiones
        {own.length > 0 && <span className="cm-count">{own.length}</span>}
      </h3>
      {own.length === 0 && <p className="cm-muted">Sin conexiones. Créalas desde el lienzo.</p>}
      <ul className="cm-list">
        {own.map(connector => {
          const otherId = connector.source_id === card.id ? connector.target_id : connector.source_id;
          const other = cards?.find(c => c.id === otherId);
          const title = other?.title ?? 'Tarjeta no disponible';
          return (
            <li key={connector.id} className="cm-connection">
              <div>
                <span className="cm-muted">
                  {relation(connector, card.id)}
                  {connector.label && ` · ${connector.label}`}
                </span>
                <button
                  type="button"
                  className="cm-link"
                  disabled={!other}
                  onClick={() => {
                    blurActive();
                    openCard(otherId);
                  }}
                >
                  {title}
                </button>
              </div>
              <button
                type="button"
                className="cm-remove"
                aria-label={`Quitar conexión con ${title}`}
                onClick={() => removeConnector(connector.id)}
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
