/** The people in the landing page pictures. They are made up. */
export type Look = { skin: string; hair: string; shirt: string; style: 'short' | 'long' | 'bun' | 'afro' | 'scarf' | 'beard'; glasses?: boolean };

export const LOOKS: Look[] = [
  { skin: '#8f5439', hair: '#1c1220', shirt: '#ff7d6b', style: 'afro' },
  { skin: '#eab893', hair: '#6b3a22', shirt: '#48c9b0', style: 'short', glasses: true },
  { skin: '#5e3726', hair: '#140d18', shirt: '#f7f4ff', style: 'beard' },
  { skin: '#c98b62', hair: '#2f6fb3', shirt: '#7fb4ff', style: 'scarf' },
  { skin: '#a5683f', hair: '#20131c', shirt: '#ffb054', style: 'bun' },
  { skin: '#f3c9ab', hair: '#a8431f', shirt: '#2f8f7a', style: 'long' },
  { skin: '#7a4630', hair: '#1c1220', shirt: '#f2a7d8', style: 'long' },
  { skin: '#d9a07a', hair: '#2a1a1e', shirt: '#ffffff', style: 'short' },
];
