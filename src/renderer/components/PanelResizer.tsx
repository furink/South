import { memo, useCallback, useEffect, useRef, useState } from 'react';

interface PanelResizerProps {
  orientation: 'vertical' | 'horizontal';
  ariaLabel: string;
  onDragDelta: (delta: number) => void;
  onDoubleClickReset?: () => void;
  className?: string;
}

/**
 * Divisor arrastável reutilizável para redimensionamento de painéis com mouse.
 * Emite apenas o delta desde o último movimento para facilitar cálculos com clamp.
 */
export const PanelResizer = memo(function PanelResizer({
  orientation,
  ariaLabel,
  onDragDelta,
  onDoubleClickReset,
  className = '',
}: PanelResizerProps) {
  const [isDragging, setIsDragging] = useState(false);
  const lastPosRef = useRef<number>(0);

  const handleMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      lastPosRef.current = orientation === 'vertical' ? event.clientX : event.clientY;
      setIsDragging(true);
    },
    [orientation],
  );

  useEffect(() => {
    if (!isDragging) return;

    const bodyClass =
      orientation === 'vertical' ? 'south-is-resizing-col' : 'south-is-resizing-row';
    document.body.classList.add(bodyClass);

    const handleMouseMove = (event: MouseEvent) => {
      const currentPos = orientation === 'vertical' ? event.clientX : event.clientY;
      const delta = currentPos - lastPosRef.current;
      if (delta !== 0) {
        lastPosRef.current = currentPos;
        onDragDelta(delta);
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);

    return () => {
      document.body.classList.remove(bodyClass);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
    };
  }, [isDragging, orientation, onDragDelta]);

  return (
    <div
      role="separator"
      aria-orientation={orientation}
      aria-label={ariaLabel}
      className={`south-panel-resizer south-panel-resizer-${orientation} ${isDragging ? 'is-dragging' : ''} ${className}`.trim()}
      onMouseDown={handleMouseDown}
      onDoubleClick={onDoubleClickReset}
    />
  );
});
