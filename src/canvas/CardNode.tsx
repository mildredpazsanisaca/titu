import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { CardPreview } from '../cards/CardPreview';
import type { HandleSide } from '../types';
import type { CardNodeType } from './model';

const HANDLES: { id: HandleSide; position: Position; label: string }[] = [
  { id: 'top', position: Position.Top, label: 'arriba' },
  { id: 'right', position: Position.Right, label: 'derecha' },
  { id: 'bottom', position: Position.Bottom, label: 'abajo' },
  { id: 'left', position: Position.Left, label: 'izquierda' },
];

function CardNodeComponent({ data }: NodeProps<CardNodeType>) {
  const { card, done } = data;
  return (
    <>
      {/* Color, borde y disposición (también en círculo) los pone CardPreview. */}
      <div className={`cv-card cv-card--${card.shape}`}>
        <div className="cv-card__content">
          <CardPreview card={card} done={done} />
        </div>
        {/* Zoom semántico: solo visible con el lienzo alejado. */}
        <div className="cv-card__far" style={{ background: `var(--c-${card.color})` }} aria-hidden="true">
          <span>{done ? '✓ ' : ''}{card.title || 'Sin título'}</span>
        </div>
      </div>
      {HANDLES.map(handle => (
        <Handle
          key={handle.id}
          id={handle.id}
          type="source"
          position={handle.position}
          className="cv-handle"
          aria-label={`Conectar desde ${handle.label}`}
        />
      ))}
    </>
  );
}

export const CardNode = memo(CardNodeComponent);
