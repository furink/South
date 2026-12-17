import {
  cloneElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  computeTooltipPosition,
  type TooltipCoordinates,
  type TooltipPlacement,
} from '../utils/tooltipPosition';

export interface TooltipProps {
  content: ReactNode;
  placement?: TooltipPlacement;
  delayMs?: number;
  disabled?: boolean;
  className?: string;
  children: ReactElement<HTMLAttributes<HTMLElement>>;
}

/**
 * Tooltip global estilizada do Design System (Clean/Dark) renderizada via Portal.
 */
export function Tooltip({
  content,
  placement = 'top',
  delayMs = 280,
  disabled = false,
  className,
  children,
}: TooltipProps) {
  const tooltipId = useId();
  const triggerElRef = useRef<HTMLElement | null>(null);
  const tooltipElRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<TooltipCoordinates>({
    top: -9999,
    left: -9999,
    placement,
  });

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearTimer();
    setIsOpen(false);
  }, [clearTimer]);

  const scheduleOpen = useCallback(
    (target: HTMLElement) => {
      triggerElRef.current = target;
      clearTimer();
      if (delayMs <= 0) {
        setIsOpen(true);
        return;
      }
      timerRef.current = window.setTimeout(() => {
        setIsOpen(true);
      }, delayMs);
    },
    [clearTimer, delayMs],
  );

  const updatePosition = useCallback(() => {
    const triggerEl = triggerElRef.current;
    const tooltipEl = tooltipElRef.current;
    if (!triggerEl || !tooltipEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const tooltipRect = tooltipEl.getBoundingClientRect();
    const next = computeTooltipPosition(
      triggerRect,
      { width: tooltipRect.width, height: tooltipRect.height },
      { width: window.innerWidth, height: window.innerHeight },
      placement,
    );
    setCoords(next);
  }, [placement]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, content, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleWindowChange = () => updatePosition();
    const handleGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        hide();
      }
    };

    window.addEventListener('resize', handleWindowChange);
    window.addEventListener('scroll', handleWindowChange, true);
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('resize', handleWindowChange);
      window.removeEventListener('scroll', handleWindowChange, true);
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [isOpen, updatePosition, hide]);

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  const hasContent = content !== null && content !== undefined && content !== '';
  if (disabled || !hasContent) {
    return children;
  }

  const childProps = children.props;
  const mergedDescribedBy = isOpen
    ? [childProps['aria-describedby'], tooltipId].filter(Boolean).join(' ')
    : childProps['aria-describedby'];

  const trigger = cloneElement(children, {
    'aria-describedby': mergedDescribedBy,
    onMouseEnter: (event: MouseEvent<HTMLElement>) => {
      childProps.onMouseEnter?.(event);
      scheduleOpen(event.currentTarget);
    },
    onMouseLeave: (event: MouseEvent<HTMLElement>) => {
      childProps.onMouseLeave?.(event);
      hide();
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      childProps.onFocus?.(event);
      scheduleOpen(event.currentTarget);
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      childProps.onBlur?.(event);
      hide();
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      childProps.onKeyDown?.(event);
      if (event.key === 'Escape') {
        hide();
      }
    },
  });

  return (
    <>
      {trigger}
      {isOpen &&
        createPortal(
          <div
            ref={tooltipElRef}
            id={tooltipId}
            role="tooltip"
            data-placement={coords.placement}
            className={className ? `south-tooltip ${className}` : 'south-tooltip'}
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
          >
            {content}
          </div>,
          document.body,
        )}
    </>
  );
}
