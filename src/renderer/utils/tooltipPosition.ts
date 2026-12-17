export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface RectLike {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SizeLike {
  width: number;
  height: number;
}

export interface TooltipCoordinates {
  top: number;
  left: number;
  placement: TooltipPlacement;
}

const OPPOSITE_PLACEMENT: Record<TooltipPlacement, TooltipPlacement> = {
  top: 'bottom',
  bottom: 'top',
  left: 'right',
  right: 'left',
};

function computeRawCoordinates(
  trigger: RectLike,
  tooltip: SizeLike,
  placement: TooltipPlacement,
  gap: number,
): { top: number; left: number } {
  switch (placement) {
    case 'top':
      return {
        top: trigger.top - tooltip.height - gap,
        left: trigger.left + (trigger.width - tooltip.width) / 2,
      };
    case 'bottom':
      return {
        top: trigger.bottom + gap,
        left: trigger.left + (trigger.width - tooltip.width) / 2,
      };
    case 'left':
      return {
        top: trigger.top + (trigger.height - tooltip.height) / 2,
        left: trigger.left - tooltip.width - gap,
      };
    case 'right':
      return {
        top: trigger.top + (trigger.height - tooltip.height) / 2,
        left: trigger.right + gap,
      };
  }
}

function fitsPrimaryAxis(
  coords: { top: number; left: number },
  tooltip: SizeLike,
  viewport: SizeLike,
  placement: TooltipPlacement,
  padding: number,
): boolean {
  switch (placement) {
    case 'top':
      return coords.top >= padding;
    case 'bottom':
      return coords.top + tooltip.height <= viewport.height - padding;
    case 'left':
      return coords.left >= padding;
    case 'right':
      return coords.left + tooltip.width <= viewport.width - padding;
  }
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Calcula a posição ideal do tooltip evitando cortes nas bordas da viewport.
 */
export function computeTooltipPosition(
  trigger: RectLike,
  tooltip: SizeLike,
  viewport: SizeLike,
  preferredPlacement: TooltipPlacement = 'top',
  gap = 8,
  padding = 8,
): TooltipCoordinates {
  let activePlacement = preferredPlacement;
  let coords = computeRawCoordinates(trigger, tooltip, activePlacement, gap);

  if (!fitsPrimaryAxis(coords, tooltip, viewport, activePlacement, padding)) {
    const opposite = OPPOSITE_PLACEMENT[activePlacement];
    const oppositeCoords = computeRawCoordinates(trigger, tooltip, opposite, gap);
    if (fitsPrimaryAxis(oppositeCoords, tooltip, viewport, opposite, padding)) {
      activePlacement = opposite;
      coords = oppositeCoords;
    }
  }

  return {
    top: clamp(coords.top, padding, viewport.height - tooltip.height - padding),
    left: clamp(coords.left, padding, viewport.width - tooltip.width - padding),
    placement: activePlacement,
  };
}
