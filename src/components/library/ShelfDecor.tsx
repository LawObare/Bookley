import type { ShelfDecorId, ShelfWoodFinish } from '@/db/schema';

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
  { id: 'pothos', label: 'Trailing Pothos', group: 'Plants' },
  { id: 'cactus', label: 'Mini Cactus', group: 'Plants' },
  { id: 'bonsai', label: 'Bonsai Tree', group: 'Plants' },
  { id: 'sleeping-cat', label: 'Sleeping Cat', group: 'Reading Objects' },
  { id: 'mug', label: 'Steaming Mug', group: 'Reading Objects' },
  { id: 'lamp', label: 'Vintage Lamp', group: 'Reading Objects' },
  { id: 'globe', label: 'Mini Globe', group: 'Reading Objects' },
  { id: 'hourglass', label: 'Hourglass', group: 'Reading Objects' },
  { id: 'candle', label: 'Scented Candle', group: 'Reading Objects' },
  { id: 'inkwell', label: 'Pen & Inkwell', group: 'Reading Objects' },
];

export function ShelfDecorItem({ id }: { id: ShelfDecorId }) {
  switch (id) {
    case 'snake-plant':
      return (
        <svg width="52" height="66" viewBox="0 0 60 72" fill="none" aria-hidden="true" className="shrink-0 self-end -mb-[1px]">
          <path d="M30 42 C24 26, 18 16, 16 12 C22 18, 28 28, 30 42 Z" fill="#5D7D69" />
          <path d="M30 42 C32 24, 34 10, 32 6 C36 16, 36 28, 30 42 Z" fill="#71947E" />
          <path d="M30 42 C38 26, 44 18, 48 16 C42 24, 36 32, 30 42 Z" fill="#4E6D5A" />
          <polygon points="16,42 44,42 40,72 20,72" fill="#9C5F5B" />
          <rect x="14" y="38" width="32" height="6" rx="2" fill="#B2726E" />
        </svg>
      );
    case 'pothos':
      return (
        <svg width="54" height="72" viewBox="0 0 60 80" fill="none" aria-hidden="true" className="shrink-0 self-end -mb-[18px] z-10">
          {/* Draping vine spilling down over the front wooden ledge */}
          <path d="M24 38 C16 48, 20 62, 14 74" stroke="#4F7358" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M38 38 C46 50, 40 60, 44 68" stroke="#4F7358" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="18" cy="48" rx="6" ry="4" transform="rotate(-25 18 48)" fill="#6E9976" />
          <ellipse cx="18" cy="60" rx="5.5" ry="3.8" transform="rotate(20 18 60)" fill="#5C8564" />
          <ellipse cx="14" cy="72" rx="5" ry="3.5" transform="rotate(-15 14 72)" fill="#7AA882" />
          <ellipse cx="44" cy="52" rx="5.5" ry="3.8" transform="rotate(25 44 52)" fill="#6E9976" />
          <ellipse cx="43" cy="64" rx="5" ry="3.5" transform="rotate(-20 43 64)" fill="#5C8564" />
          <circle cx="24" cy="24" r="9" fill="#6E9976" />
          <circle cx="36" cy="22" r="8" fill="#5C8564" />
          <circle cx="30" cy="18" r="7" fill="#7AA882" />
          <polygon points="16,30 44,30 41,54 19,54" fill="#E8DED6" />
          <rect x="14" y="27" width="32" height="5" rx="2" fill="#F4EDE7" />
        </svg>
      );
    case 'cactus':
      return (
        <svg width="42" height="58" viewBox="0 0 48 64" fill="none" aria-hidden="true" className="shrink-0 self-end -mb-[1px]">
          <rect x="18" y="10" width="12" height="30" rx="6" fill="#5E8C68" />
          <path d="M18 28 H13 A4 4 0 0 1 9 24 V19" stroke="#5E8C68" strokeWidth="6" strokeLinecap="round" />
          <path d="M30 23 H35 A4 4 0 0 0 39 19 V15" stroke="#5E8C68" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="24" cy="10" r="3" fill="#F472B6" />
          <polygon points="12,40 36,40 33,64 15,64" fill="#C4785C" />
          <rect x="10" y="37" width="28" height="5" rx="2" fill="#D68A6E" />
        </svg>
      );
    case 'bonsai':
      return (
        <svg width="62" height="68" viewBox="0 0 72 74" fill="none" aria-hidden="true" className="shrink-0 self-end -mb-[1px]">
          <path d="M36 58 C34 46, 26 42, 28 32 C30 24, 42 26, 44 18" stroke="#5C4234" strokeWidth="5" strokeLinecap="round" />
          <path d="M30 38 C22 36, 18 32, 16 28" stroke="#5C4234" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="18" cy="24" rx="13" ry="7" fill="#537A5E" />
          <ellipse cx="44" cy="16" rx="16" ry="8" fill="#638E6E" />
          <ellipse cx="32" cy="28" rx="12" ry="6" fill="#4A6E54" />
          <path d="M18 58 H54 L50 70 H22 Z" fill="#4A3E42" />
          <rect x="15" y="55" width="42" height="4" rx="1.5" fill="#635358" />
        </svg>
      );
    case 'sleeping-cat':
      return (
        <svg width="58" height="36" viewBox="0 0 70 42" fill="none" aria-hidden="true" className="shrink-0 self-end -mb-[1px]">
          <path d="M10 38 C10 20, 28 14, 44 18 C54 20, 62 28, 60 38 Z" fill="#D9C6B8" />
          <path d="M46 18 L50 10 L56 17" fill="#D9C6B8" />
          <path d="M54 19 L60 12 L63 22" fill="#D9C6B8" />
          <path d="M10 38 C10 30, 18 28, 28 31" stroke="#A68B78" strokeWidth="3" strokeLinecap="round" />
          <path d="M48 25 C50 27, 52 27, 54 25" stroke="#3B2E28" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M16 37 H58" stroke="#BFA796" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'mug':
      return (
        <svg width="40" height="46" viewBox="0 0 46 52" fill="none" aria-hidden="true" className="shrink-0 self-end -mb-[1px]">
          <path d="M16 14 C14 9, 18 7, 16 3" stroke="#D8CFCC" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
          <path d="M24 14 C22 9, 26 7, 24 3" stroke="#D8CFCC" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
          <path d="M32 26 H37 A5 5 0 0 1 37 38 H32" stroke="#FAF8F7" strokeWidth="3.5" />
          <rect x="8" y="20" width="24" height="30" rx="4" fill="#FAF8F7" />
          <rect x="8" y="29" width="24" height="7" fill="#BE185D" opacity="0.85" />
        </svg>
      );
    case 'lamp':
      return (
        <svg width="48" height="68" viewBox="0 0 56 76" fill="none" aria-hidden="true" className="shrink-0 self-end -mb-[1px]">
          <ellipse cx="28" cy="24" rx="18" ry="10" fill="#FDE68A" opacity="0.28" />
          <path d="M14 28 L20 12 H36 L42 28 Z" fill="#D4B06A" stroke="#8A692C" strokeWidth="1.2" />
          <line x1="28" y1="28" x2="28" y2="68" stroke="#B89146" strokeWidth="3.5" />
          <ellipse cx="28" cy="70" rx="12" ry="4" fill="#8A692C" />
        </svg>
      );
    case 'globe':
      return (
        <svg width="48" height="62" viewBox="0 0 56 72" fill="none" aria-hidden="true" className="shrink-0 self-end -mb-[1px]">
          <circle cx="28" cy="28" r="18" fill="#5D7D8C" />
          <path d="M18 22 C24 18, 28 24, 34 20 C38 24, 36 32, 30 34 C24 36, 16 32, 18 22 Z" fill="#82A690" opacity="0.85" />
          <path d="M16 14 A22 22 0 1 1 40 42" stroke="#C6A054" strokeWidth="2.5" fill="none" />
          <line x1="28" y1="50" x2="28" y2="64" stroke="#B89146" strokeWidth="3" />
          <ellipse cx="28" cy="66" rx="12" ry="4" fill="#8A692C" />
        </svg>
      );
    case 'hourglass':
      return (
        <svg width="36" height="54" viewBox="0 0 42 62" fill="none" aria-hidden="true" className="shrink-0 self-end -mb-[1px]">
          <rect x="6" y="4" width="30" height="4" rx="2" fill="#8A692C" />
          <rect x="6" y="54" width="30" height="4" rx="2" fill="#8A692C" />
          <path d="M11 8 L31 8 L23 31 L31 54 L11 54 L19 31 Z" fill="rgba(250,248,247,0.16)" stroke="#D4B06A" strokeWidth="1.5" />
          <path d="M16 16 H26 L21 28 Z" fill="#E6C98C" />
          <path d="M14 54 L21 40 L28 54 Z" fill="#E6C98C" />
        </svg>
      );
    case 'candle':
      return (
        <svg width="34" height="50" viewBox="0 0 40 58" fill="none" aria-hidden="true" className="shrink-0 self-end -mb-[1px]">
          <circle cx="20" cy="14" r="9" fill="#FDE68A" opacity="0.28" />
          <path d="M20 7 C23 12, 24 16, 20 18 C16 16, 17 12, 20 7 Z" fill="#F59E0B" />
          <rect x="11" y="21" width="18" height="33" rx="2" fill="#F5ECE1" />
          <rect x="11" y="34" width="18" height="20" rx="2" fill="#BE185D" opacity="0.22" />
          <rect x="7" y="52" width="26" height="4" rx="2" fill="#B89146" />
        </svg>
      );
    case 'inkwell':
      return (
        <svg width="42" height="52" viewBox="0 0 48 58" fill="none" aria-hidden="true" className="shrink-0 self-end -mb-[1px]">
          <path d="M26 34 L38 6" stroke="#FAF8F7" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M38 6 C32 10, 29 18, 28 24 C34 22, 39 14, 38 6 Z" fill="#F472B6" opacity="0.88" />
          <rect x="12" y="32" width="20" height="22" rx="4" fill="#263B5E" stroke="#466391" strokeWidth="1.2" />
          <rect x="16" y="27" width="12" height="5" rx="1.5" fill="#B89146" />
        </svg>
      );
  }
}
