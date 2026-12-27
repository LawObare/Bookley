import type { BookRecord, ShelfDecorId, ShelfDecorPlacement, ShelfWoodFinish } from '@/db/schema';
import { computeSpineDimensions } from './colorUtils';
import abacusSvg from '@/assets/decor/abacus.svg';
import alembicSvg from '@/assets/decor/alembic.svg';
import amphoraSvg from '@/assets/decor/amphora.svg';
import bambooSvg from '@/assets/decor/bamboo.svg';
import bonsaiSvg from '@/assets/decor/bonsai.svg';
import bouquetSvg from '@/assets/decor/bouquet.svg';
import cactusSvg from '@/assets/decor/cactus.svg';
import cameraSvg from '@/assets/decor/camera.svg';
import candleSvg from '@/assets/decor/candle.svg';
import chessSvg from '@/assets/decor/chess.svg';
import clockSvg from '@/assets/decor/clock.svg';
import compassSvg from '@/assets/decor/compass.svg';
import coralSvg from '@/assets/decor/coral.svg';
import crownSvg from '@/assets/decor/crown.svg';
import crystalSvg from '@/assets/decor/crystal.svg';
import deskLampSvg from '@/assets/decor/desk-lamp.svg';
import diceSvg from '@/assets/decor/dice.svg';
import duckSvg from '@/assets/decor/duck.svg';
import fernSvg from '@/assets/decor/fern.svg';
import framedArtSvg from '@/assets/decor/framed-art.svg';
import glassesSvg from '@/assets/decor/glasses.svg';
import globeSvg from '@/assets/decor/globe.svg';
import headphonesSvg from '@/assets/decor/headphones.svg';
import hourglassSvg from '@/assets/decor/hourglass.svg';
import inkwellSvg from '@/assets/decor/inkwell.svg';
import lampSvg from '@/assets/decor/lamp.svg';
import lanternSvg from '@/assets/decor/lantern.svg';
import mantelClockSvg from '@/assets/decor/mantel-clock.svg';
import microscopeSvg from '@/assets/decor/microscope.svg';
import moaiSvg from '@/assets/decor/moai.svg';
import mugSvg from '@/assets/decor/mug.svg';
import mushroomSvg from '@/assets/decor/mushroom.svg';
import nestingDollSvg from '@/assets/decor/nesting-doll.svg';
import oilLampSvg from '@/assets/decor/oil-lamp.svg';
import owlSvg from '@/assets/decor/owl.svg';
import pothosSvg from '@/assets/decor/pothos.svg';
import projectorSvg from '@/assets/decor/projector.svg';
import radioSvg from '@/assets/decor/radio.svg';
import robotSvg from '@/assets/decor/robot.svg';
import rocketSvg from '@/assets/decor/rocket.svg';
import sailboatSvg from '@/assets/decor/sailboat.svg';
import scalesSvg from '@/assets/decor/scales.svg';
import scrollSvg from '@/assets/decor/scroll.svg';
import shellSvg from '@/assets/decor/shell.svg';
import snakePlantSvg from '@/assets/decor/snake-plant.svg';
import sproutPotSvg from '@/assets/decor/sprout-pot.svg';
import sunflowerSvg from '@/assets/decor/sunflower.svg';
import teapotSvg from '@/assets/decor/teapot.svg';
import teddySvg from '@/assets/decor/teddy.svg';
import telescopeSvg from '@/assets/decor/telescope.svg';
import trophySvg from '@/assets/decor/trophy.svg';
import violinSvg from '@/assets/decor/violin.svg';

export const MAX_DECOR_PER_SHELF = 5;
export const DECOR_X_MIN = 0.06;
export const DECOR_X_MAX = 0.94;
export const DEFAULT_DECOR_X_SPREAD = [0.86, 0.72, 0.58, 0.44, 0.3] as const;

/** Clamps a normalized shelf-floor horizontal position into the safe interior range. */
export function clampDecorX(x: number): number {
  if (!Number.isFinite(x)) return DEFAULT_DECOR_X_SPREAD[0];
  const clamped = Math.max(DECOR_X_MIN, Math.min(DECOR_X_MAX, x));
  return Math.round(clamped * 10000) / 10000;
}

/** Resolves a free-placed prop's horizontal shelf position, spreading legacy entries cleanly. */
export function resolveFreeDecorX(
  placement: Pick<ShelfDecorPlacement, 'x'>,
  fallbackIndex: number,
): number {
  if (typeof placement.x === 'number' && Number.isFinite(placement.x)) {
    return clampDecorX(placement.x);
  }
  return DEFAULT_DECOR_X_SPREAD[
    Math.abs(fallbackIndex) % DEFAULT_DECOR_X_SPREAD.length
  ];
}

/** Picks an open horizontal spot along the shelf floor so newly added props never stack. */
export function pickDefaultDecorX(
  existing: Array<Pick<ShelfDecorPlacement, 'x'>>,
): number {
  const used = existing
    .map((item) => item.x)
    .filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  for (const candidate of DEFAULT_DECOR_X_SPREAD) {
    if (used.every((x) => Math.abs(x - candidate) >= 0.1)) {
      return candidate;
    }
  }
  return 0.5;
}

export interface ShelfWoodTheme {
  id: ShelfWoodFinish;
  label: string;
  back: string;
  ceiling: string;
  side: string;
  floor: string;
  wood: string;
  lip: string;
  plaqueBg: string;
  plaqueBorder: string;
  plaqueText: string;
}

export const SHELF_WOOD_THEMES: Record<ShelfWoodFinish, ShelfWoodTheme> = {
  mahogany: {
    id: 'mahogany',
    label: 'Espresso Mahogany',
    back: '#2A1D1F',
    ceiling: '#1C1315',
    side: '#352426',
    floor: '#53393C',
    wood: '#463032',
    lip: '#362426',
    plaqueBg: 'linear-gradient(180deg, #E2C57E 0%, #B89146 100%)',
    plaqueBorder: '#7C5D24',
    plaqueText: '#2A1C0A',
  },
  oak: {
    id: 'oak',
    label: 'Honey Oak',
    back: '#4E3C2A',
    ceiling: '#382A1D',
    side: '#74563A',
    floor: '#B68C61',
    wood: '#A67C52',
    lip: '#805C38',
    plaqueBg: 'linear-gradient(180deg, #F0DEC0 0%, #CBB082 100%)',
    plaqueBorder: '#7D633A',
    plaqueText: '#2B2012',
  },
  walnut: {
    id: 'walnut',
    label: 'Classic Walnut',
    back: '#261D17',
    ceiling: '#1A130F',
    side: '#3B2A20',
    floor: '#6A4E3B',
    wood: '#5C4332',
    lip: '#402D21',
    plaqueBg: 'linear-gradient(180deg, #E2C57E 0%, #B89146 100%)',
    plaqueBorder: '#7C5D24',
    plaqueText: '#2A1C0A',
  },
  chalk: {
    id: 'chalk',
    label: 'Chalk White',
    back: '#DFD9D4',
    ceiling: '#C9C1BC',
    side: '#EBE5E0',
    floor: '#FAF7F4',
    wood: '#F4F0EC',
    lip: '#CEC6C0',
    plaqueBg: 'linear-gradient(180deg, #3A3234 0%, #231A1D 100%)',
    plaqueBorder: '#161113',
    plaqueText: '#FAF8F7',
  },
  charcoal: {
    id: 'charcoal',
    label: 'Matte Charcoal',
    back: '#1C1B1D',
    ceiling: '#121113',
    side: '#28262A',
    floor: '#3E3B40',
    wood: '#333135',
    lip: '#232225',
    plaqueBg: 'linear-gradient(180deg, #D9C398 0%, #A98E5C 100%)',
    plaqueBorder: '#695736',
    plaqueText: '#1D1710',
  },
};

export type ShelfDecorGroup = 'Plants' | 'Desk & Study' | 'Curios & Collectibles';

export interface ShelfDecorMeta {
  id: ShelfDecorId;
  label: string;
  group: ShelfDecorGroup;
}

export const SHELF_DECOR_CATALOG: ShelfDecorMeta[] = [
  // Plants (12)
  { id: 'snake-plant', label: 'Snake Plant', group: 'Plants' },
  { id: 'pothos', label: 'Leafy Houseplant', group: 'Plants' },
  { id: 'fern', label: 'Potted Fern', group: 'Plants' },
  { id: 'cactus', label: 'Mini Cactus', group: 'Plants' },
  { id: 'bonsai', label: 'Bonsai Tree', group: 'Plants' },
  { id: 'sprout-pot', label: 'Mini Sprout', group: 'Plants' },
  { id: 'bamboo', label: 'Lucky Bamboo', group: 'Plants' },
  { id: 'amphora', label: 'Terracotta Vase', group: 'Plants' },
  { id: 'sunflower', label: 'Sunflower', group: 'Plants' },
  { id: 'bouquet', label: 'Flower Bouquet', group: 'Plants' },
  { id: 'mushroom', label: 'Woodland Mushroom', group: 'Plants' },
  { id: 'coral', label: 'Sea Coral', group: 'Plants' },
  // Desk & Study (16)
  { id: 'mug', label: 'Steaming Mug', group: 'Desk & Study' },
  { id: 'teapot', label: 'Ceramic Teapot', group: 'Desk & Study' },
  { id: 'lamp', label: 'Vintage Lamp', group: 'Desk & Study' },
  { id: 'desk-lamp', label: 'Reading Lamp', group: 'Desk & Study' },
  { id: 'globe', label: 'Mini Globe', group: 'Desk & Study' },
  { id: 'hourglass', label: 'Hourglass', group: 'Desk & Study' },
  { id: 'candle', label: 'Scented Candle', group: 'Desk & Study' },
  { id: 'inkwell', label: 'Pen & Inkwell', group: 'Desk & Study' },
  { id: 'clock', label: 'Alarm Clock', group: 'Desk & Study' },
  { id: 'mantel-clock', label: 'Mantel Clock', group: 'Desk & Study' },
  { id: 'microscope', label: 'Microscope', group: 'Desk & Study' },
  { id: 'glasses', label: 'Reading Glasses', group: 'Desk & Study' },
  { id: 'abacus', label: 'Wooden Abacus', group: 'Desk & Study' },
  { id: 'scroll', label: 'Parchment Scroll', group: 'Desk & Study' },
  { id: 'alembic', label: 'Glass Alembic', group: 'Desk & Study' },
  { id: 'scales', label: 'Brass Scales', group: 'Desk & Study' },
  // Curios & Collectibles (24)
  { id: 'radio', label: 'Vintage Radio', group: 'Curios & Collectibles' },
  { id: 'camera', label: 'Retro Camera', group: 'Curios & Collectibles' },
  { id: 'telescope', label: 'Mini Telescope', group: 'Curios & Collectibles' },
  { id: 'crystal', label: 'Crystal Ball', group: 'Curios & Collectibles' },
  { id: 'lantern', label: 'Paper Lantern', group: 'Curios & Collectibles' },
  { id: 'trophy', label: 'Reading Trophy', group: 'Curios & Collectibles' },
  { id: 'framed-art', label: 'Framed Art', group: 'Curios & Collectibles' },
  { id: 'teddy', label: 'Cozy Bear', group: 'Curios & Collectibles' },
  { id: 'moai', label: 'Stone Statue', group: 'Curios & Collectibles' },
  { id: 'nesting-doll', label: 'Nesting Doll', group: 'Curios & Collectibles' },
  { id: 'sailboat', label: 'Model Sailboat', group: 'Curios & Collectibles' },
  { id: 'compass', label: 'Brass Compass', group: 'Curios & Collectibles' },
  { id: 'headphones', label: 'Cozy Headphones', group: 'Curios & Collectibles' },
  { id: 'violin', label: 'Mini Violin', group: 'Curios & Collectibles' },
  { id: 'chess', label: 'Chess Piece', group: 'Curios & Collectibles' },
  { id: 'robot', label: 'Retro Robot', group: 'Curios & Collectibles' },
  { id: 'rocket', label: 'Model Rocket', group: 'Curios & Collectibles' },
  { id: 'owl', label: 'Library Owl', group: 'Curios & Collectibles' },
  { id: 'duck', label: 'Rubber Duck', group: 'Curios & Collectibles' },
  { id: 'crown', label: 'Mini Crown', group: 'Curios & Collectibles' },
  { id: 'dice', label: 'Game Die', group: 'Curios & Collectibles' },
  { id: 'projector', label: 'Vintage Projector', group: 'Curios & Collectibles' },
  { id: 'shell', label: 'Sea Shell', group: 'Curios & Collectibles' },
  { id: 'oil-lamp', label: 'Clay Oil Lamp', group: 'Curios & Collectibles' },
];

const SHELF_DECOR_SPECS: Record<
  ShelfDecorId,
  { src: string; widthPx: number; heightPx: number }
> = {
  // Tall statement pieces (92–116px)
  lamp: { src: lampSvg, widthPx: 82, heightPx: 116 },
  moai: { src: moaiSvg, widthPx: 68, heightPx: 106 },
  violin: { src: violinSvg, widthPx: 64, heightPx: 106 },
  bamboo: { src: bambooSvg, widthPx: 56, heightPx: 104 },
  rocket: { src: rocketSvg, widthPx: 66, heightPx: 100 },
  amphora: { src: amphoraSvg, widthPx: 66, heightPx: 98 },
  microscope: { src: microscopeSvg, widthPx: 74, heightPx: 98 },
  telescope: { src: telescopeSvg, widthPx: 82, heightPx: 96 },
  sunflower: { src: sunflowerSvg, widthPx: 66, heightPx: 96 },
  'snake-plant': { src: snakePlantSvg, widthPx: 74, heightPx: 94 },
  'desk-lamp': { src: deskLampSvg, widthPx: 76, heightPx: 94 },
  trophy: { src: trophySvg, widthPx: 72, heightPx: 94 },
  globe: { src: globeSvg, widthPx: 76, heightPx: 92 },
  // Medium / wide shelf pieces (66–90px)
  bonsai: { src: bonsaiSvg, widthPx: 96, heightPx: 90 },
  alembic: { src: alembicSvg, widthPx: 74, heightPx: 90 },
  pothos: { src: pothosSvg, widthPx: 72, heightPx: 86 },
  bouquet: { src: bouquetSvg, widthPx: 74, heightPx: 84 },
  fern: { src: fernSvg, widthPx: 84, heightPx: 82 },
  radio: { src: radioSvg, widthPx: 92, heightPx: 80 },
  'framed-art': { src: framedArtSvg, widthPx: 78, heightPx: 78 },
  teddy: { src: teddySvg, widthPx: 68, heightPx: 78 },
  sailboat: { src: sailboatSvg, widthPx: 78, heightPx: 76 },
  scales: { src: scalesSvg, widthPx: 80, heightPx: 76 },
  lantern: { src: lanternSvg, widthPx: 54, heightPx: 74 },
  robot: { src: robotSvg, widthPx: 64, heightPx: 74 },
  owl: { src: owlSvg, widthPx: 60, heightPx: 72 },
  headphones: { src: headphonesSvg, widthPx: 68, heightPx: 70 },
  projector: { src: projectorSvg, widthPx: 78, heightPx: 70 },
  abacus: { src: abacusSvg, widthPx: 74, heightPx: 68 },
  'mantel-clock': { src: mantelClockSvg, widthPx: 86, heightPx: 66 },
  hourglass: { src: hourglassSvg, widthPx: 46, heightPx: 66 },
  coral: { src: coralSvg, widthPx: 64, heightPx: 66 },
  // Petite & tiny trinkets (28–62px)
  scroll: { src: scrollSvg, widthPx: 58, heightPx: 62 },
  'nesting-doll': { src: nestingDollSvg, widthPx: 44, heightPx: 58 },
  crystal: { src: crystalSvg, widthPx: 50, heightPx: 58 },
  teapot: { src: teapotSvg, widthPx: 64, heightPx: 56 },
  chess: { src: chessSvg, widthPx: 40, heightPx: 56 },
  inkwell: { src: inkwellSvg, widthPx: 46, heightPx: 52 },
  candle: { src: candleSvg, widthPx: 36, heightPx: 50 },
  mushroom: { src: mushroomSvg, widthPx: 44, heightPx: 50 },
  duck: { src: duckSvg, widthPx: 50, heightPx: 50 },
  cactus: { src: cactusSvg, widthPx: 36, heightPx: 48 },
  clock: { src: clockSvg, widthPx: 42, heightPx: 48 },
  mug: { src: mugSvg, widthPx: 44, heightPx: 48 },
  'sprout-pot': { src: sproutPotSvg, widthPx: 38, heightPx: 46 },
  camera: { src: cameraSvg, widthPx: 52, heightPx: 44 },
  'oil-lamp': { src: oilLampSvg, widthPx: 52, heightPx: 42 },
  shell: { src: shellSvg, widthPx: 42, heightPx: 40 },
  compass: { src: compassSvg, widthPx: 36, heightPx: 38 },
  crown: { src: crownSvg, widthPx: 48, heightPx: 38 },
  dice: { src: diceSvg, widthPx: 34, heightPx: 34 },
  glasses: { src: glassesSvg, widthPx: 50, heightPx: 28 },
};

export interface ShelfTier<T> {
  startIdx: number;
  books: T[];
}

export interface PartitionShelfOptions {
  shelfWidth: number;
  freeDecorCount: number;
  inlineDecorSlots?: ReadonlySet<number>;
}

/**
 * Packs standing books into wooden shelf tiers using real worst-case pixel widths
 * (including opening any book on the tier and reserving room for floor props on the last tier).
 */
export function partitionShelfBooksIntoTiers<T extends Pick<BookRecord, 'id' | 'pageCount'>>(
  books: readonly T[],
  options: PartitionShelfOptions,
): Array<ShelfTier<T>> {
  if (books.length === 0) {
    return [{ startIdx: 0, books: [] }];
  }

  const isCompact = options.shelfWidth < 640;
  const padding = isCompact ? 40 : 96;
  const usableWidth = Math.max(160, options.shelfWidth - padding);
  const openBookWidth = isCompact ? 112 : 132;
  const openMargin = isCompact ? 16 : 24;
  const spineScale = isCompact ? 0.86 : 1;
  const inlineDecorWidth = isCompact ? 84 : 104;
  const gap = 6;

  const tierWorstCaseOpenWidth = (slice: readonly T[], startIdx: number): number => {
    const spineWidths = slice.map((book) =>
      Math.round(computeSpineDimensions(book).width * spineScale),
    );
    let total = 0;
    let itemCount = 0;
    for (let i = 0; i < slice.length; i += 1) {
      if (options.inlineDecorSlots?.has(startIdx + i)) {
        total += inlineDecorWidth;
        itemCount += 1;
      }
      total += spineWidths[i];
      itemCount += 1;
    }
    if (itemCount > 1) {
      total += (itemCount - 1) * gap;
    }
    const minSpineW = spineWidths.length > 0 ? Math.min(...spineWidths) : openBookWidth;
    total += Math.max(0, openBookWidth + openMargin - minSpineW);
    return total;
  };

  const tiers: Array<ShelfTier<T>> = [];
  let tierStart = 0;
  let current: T[] = [];

  for (let i = 0; i < books.length; i += 1) {
    const book = books[i];
    if (current.length === 0) {
      current = [book];
      continue;
    }
    const candidate = [...current, book];
    if (tierWorstCaseOpenWidth(candidate, tierStart) <= usableWidth) {
      current = candidate;
    } else {
      tiers.push({ startIdx: tierStart, books: current });
      tierStart = i;
      current = [book];
    }
  }
  if (current.length > 0) {
    tiers.push({ startIdx: tierStart, books: current });
  }

  // Reserve horizontal clearance for floor props on the trailing tier so open books never collide
  if (options.freeDecorCount > 0 && tiers.length > 0) {
    const decorReserve = Math.min(
      usableWidth * 0.48,
      options.freeDecorCount * (isCompact ? 62 : 82),
    );
    const lastTier = tiers[tiers.length - 1];
    if (
      lastTier.books.length > 1 &&
      tierWorstCaseOpenWidth(lastTier.books, lastTier.startIdx) + decorReserve > usableWidth
    ) {
      const moved = lastTier.books.pop()!;
      tiers.push({
        startIdx: lastTier.startIdx + lastTier.books.length,
        books: [moved],
      });
    }
  }

  return tiers;
}

export function isShelfDecorId(id: string): id is ShelfDecorId {
  return Object.prototype.hasOwnProperty.call(SHELF_DECOR_SPECS, id);
}

export function ShelfDecorItem({
  id,
  compact = false,
  scale = 1,
}: {
  id: ShelfDecorId;
  compact?: boolean;
  scale?: number;
}) {
  const spec = SHELF_DECOR_SPECS[id];
  if (!spec) return null;
  // Compact mode preserves relative tall-vs-petite scale inside the picker modal without clipping
  const resolvedScale = compact
    ? Math.min(0.62, 56 / Math.max(spec.heightPx, 1), 72 / Math.max(spec.widthPx, 1))
    : scale;
  return (
    <img
      src={spec.src}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{
        width: Math.round(spec.widthPx * resolvedScale),
        height: Math.round(spec.heightPx * resolvedScale),
      }}
      className="pointer-events-none shrink-0 select-none self-end object-contain object-bottom -mb-[1px]"
    />
  );
}
