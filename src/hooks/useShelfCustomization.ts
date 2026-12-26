import { useEffect, useState } from 'react';
import type {
  ShelfDecorId,
  ShelfDecorPlacement,
  ShelfLabelStyle,
  ShelfWoodFinish,
} from '@/db/schema';

export interface ShelfStylePreferences {
  wood: ShelfWoodFinish;
  labelStyle: ShelfLabelStyle;
  eveningGlow: boolean;
  defaultDecor: ShelfDecorId[];
  defaultDecorPlacements?: ShelfDecorPlacement[];
}

const STORAGE_KEY = 'bookley-shelf-style';

const DEFAULT_STYLE: ShelfStylePreferences = {
  wood: 'mahogany',
  labelStyle: 'plaque',
  eveningGlow: true,
  defaultDecor: ['snake-plant'],
  defaultDecorPlacements: [{ id: 'snake-plant', slot: 999 }],
};

function loadInitialStyle(): ShelfStylePreferences {
  if (typeof window === 'undefined') return DEFAULT_STYLE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STYLE;
    const parsed = JSON.parse(raw) as Partial<ShelfStylePreferences>;
    const defaultDecor = Array.isArray(parsed.defaultDecor)
      ? parsed.defaultDecor.slice(0, 3)
      : DEFAULT_STYLE.defaultDecor;
    const defaultDecorPlacements = Array.isArray(parsed.defaultDecorPlacements)
      ? parsed.defaultDecorPlacements.slice(0, 3)
      : defaultDecor.map((id) => ({ id, slot: 999 }));
    return {
      wood: parsed.wood ?? DEFAULT_STYLE.wood,
      labelStyle: parsed.labelStyle ?? DEFAULT_STYLE.labelStyle,
      eveningGlow:
        typeof parsed.eveningGlow === 'boolean' ? parsed.eveningGlow : DEFAULT_STYLE.eveningGlow,
      defaultDecor,
      defaultDecorPlacements,
    };
  } catch {
    return DEFAULT_STYLE;
  }
}

export function useShelfCustomization() {
  const [shelfStyle, setShelfStyle] = useState<ShelfStylePreferences>(loadInitialStyle);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(shelfStyle));
  }, [shelfStyle]);

  const updateShelfStyle = (patch: Partial<ShelfStylePreferences>) => {
    setShelfStyle((prev) => ({ ...prev, ...patch }));
  };

  return { shelfStyle, updateShelfStyle };
}
