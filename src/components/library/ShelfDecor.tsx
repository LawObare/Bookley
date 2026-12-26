import type { ShelfDecorId, ShelfWoodFinish } from '@/db/schema';
import bonsaiSvg from '@/assets/decor/bonsai.svg';
import cactusSvg from '@/assets/decor/cactus.svg';
import cameraSvg from '@/assets/decor/camera.svg';
import candleSvg from '@/assets/decor/candle.svg';
import clockSvg from '@/assets/decor/clock.svg';
import crystalSvg from '@/assets/decor/crystal.svg';
import fernSvg from '@/assets/decor/fern.svg';
import globeSvg from '@/assets/decor/globe.svg';
import hourglassSvg from '@/assets/decor/hourglass.svg';
import inkwellSvg from '@/assets/decor/inkwell.svg';
import lampSvg from '@/assets/decor/lamp.svg';
import mugSvg from '@/assets/decor/mug.svg';
import pothosSvg from '@/assets/decor/pothos.svg';
import radioSvg from '@/assets/decor/radio.svg';
import snakePlantSvg from '@/assets/decor/snake-plant.svg';
import teapotSvg from '@/assets/decor/teapot.svg';
import telescopeSvg from '@/assets/decor/telescope.svg';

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

export interface ShelfDecorMeta {
  id: ShelfDecorId;
  label: string;
  group: 'Plants' | 'Reading Objects';
}

export const SHELF_DECOR_CATALOG: ShelfDecorMeta[] = [
  { id: 'snake-plant', label: 'Snake Plant', group: 'Plants' },
  { id: 'pothos', label: 'Leafy Houseplant', group: 'Plants' },
  { id: 'fern', label: 'Potted Fern', group: 'Plants' },
  { id: 'cactus', label: 'Mini Cactus', group: 'Plants' },
  { id: 'bonsai', label: 'Bonsai Tree', group: 'Plants' },
  { id: 'mug', label: 'Steaming Mug', group: 'Reading Objects' },
  { id: 'teapot', label: 'Ceramic Teapot', group: 'Reading Objects' },
  { id: 'lamp', label: 'Vintage Lamp', group: 'Reading Objects' },
  { id: 'globe', label: 'Mini Globe', group: 'Reading Objects' },
  { id: 'hourglass', label: 'Hourglass', group: 'Reading Objects' },
  { id: 'candle', label: 'Scented Candle', group: 'Reading Objects' },
  { id: 'inkwell', label: 'Pen & Inkwell', group: 'Reading Objects' },
  { id: 'radio', label: 'Vintage Radio', group: 'Reading Objects' },
  { id: 'camera', label: 'Retro Camera', group: 'Reading Objects' },
  { id: 'clock', label: 'Alarm Clock', group: 'Reading Objects' },
  { id: 'telescope', label: 'Mini Telescope', group: 'Reading Objects' },
  { id: 'crystal', label: 'Crystal Ball', group: 'Reading Objects' },
];

const SHELF_DECOR_SPECS: Record<
  ShelfDecorId,
  { src: string; widthPx: number; heightPx: number }
> = {
  'snake-plant': { src: snakePlantSvg, widthPx: 56, heightPx: 68 },
  pothos: { src: pothosSvg, widthPx: 58, heightPx: 68 },
  fern: { src: fernSvg, widthPx: 58, heightPx: 66 },
  cactus: { src: cactusSvg, widthPx: 48, heightPx: 66 },
  bonsai: { src: bonsaiSvg, widthPx: 66, heightPx: 68 },
  mug: { src: mugSvg, widthPx: 48, heightPx: 50 },
  teapot: { src: teapotSvg, widthPx: 56, heightPx: 50 },
  lamp: { src: lampSvg, widthPx: 52, heightPx: 68 },
  globe: { src: globeSvg, widthPx: 52, heightPx: 64 },
  hourglass: { src: hourglassSvg, widthPx: 44, heightPx: 56 },
  candle: { src: candleSvg, widthPx: 44, heightPx: 56 },
  inkwell: { src: inkwellSvg, widthPx: 48, heightPx: 54 },
  radio: { src: radioSvg, widthPx: 58, heightPx: 54 },
  camera: { src: cameraSvg, widthPx: 54, heightPx: 46 },
  clock: { src: clockSvg, widthPx: 48, heightPx: 54 },
  telescope: { src: telescopeSvg, widthPx: 56, heightPx: 62 },
  crystal: { src: crystalSvg, widthPx: 48, heightPx: 54 },
};

export function isShelfDecorId(id: string): id is ShelfDecorId {
  return Object.prototype.hasOwnProperty.call(SHELF_DECOR_SPECS, id);
}

export function ShelfDecorItem({ id }: { id: ShelfDecorId }) {
  const spec = SHELF_DECOR_SPECS[id];
  if (!spec) return null;
  return (
    <img
      src={spec.src}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{ width: spec.widthPx, height: spec.heightPx }}
      className="pointer-events-none shrink-0 select-none self-end object-contain object-bottom -mb-[1px]"
    />
  );
}
