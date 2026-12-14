export interface AnatomyItem {
  label: string;
  text: string;
  at: [number, number];
  side: 'left' | 'right';
  y: number;
  color?: string;
}

/**
 * Identidade visual da Associação REAL, conforme o material enviado pela
 * diretoria ("Nossa identidade nasce da nossa terra").
 */

// Logo oficial: sol, folhas (lavouras de café), pessoas e montanhas (ondas).
// `at` = posição do detalhe na imagem real-logo-escuro.webp (900x724).
export const LOGO_ANATOMY: AnatomyItem[] = [
  {
    label: 'Sol',
    text: 'A energia de quem acorda cedo para treinar e o calor da nossa gente.',
    at: [0.38, 0.27],
    side: 'left',
    y: 22,
    color: '#d99c00',
  },
  {
    label: 'Folhas',
    text: 'As lavouras de café que movimentam Martins Soares.',
    at: [0.8, 0.22],
    side: 'right',
    y: 20,
    color: '#1e8b3e',
  },
  {
    label: 'Pessoas',
    text: 'Atletas, famílias e voluntários correndo juntos.',
    at: [0.57, 0.38],
    side: 'right',
    y: 52,
    color: '#133d8f',
  },
  {
    label: 'Montanhas',
    text: 'As ondas são as serras que cercam a nossa cidade.',
    at: [0.12, 0.74],
    side: 'left',
    y: 70,
    color: '#2c5bb8',
  },
];

// Escudo do futebol (escudo-real.webp, 512x512)
export const ESCUDO_ANATOMY: AnatomyItem[] = [
  {
    label: 'Bola de futebol',
    text: 'O futebol é a primeira modalidade da associação.',
    at: [0.5, 0.07],
    side: 'right',
    y: 14,
    color: '#133d8f',
  },
  {
    label: 'Pé de café',
    text: 'Muitos jogadores começam brincando nos terreiros de café.',
    at: [0.4, 0.33],
    side: 'left',
    y: 30,
    color: '#1e8b3e',
  },
  {
    label: 'Café',
    text: 'A cultura cafeeira move a economia local e ajuda a tornar o esporte possível.',
    at: [0.5, 0.47],
    side: 'right',
    y: 55,
    color: '#6b3f1d',
  },
  {
    label: 'Ano de fundação',
    text: '2025, quando a associação foi registrada.',
    at: [0.5, 0.81],
    side: 'left',
    y: 82,
    color: '#d99c00',
  },
];

// Cores da bandeira de Martins Soares
export const CORES_MUNICIPIO = [
  { key: 'verde', nome: 'Verde', significado: 'Esperança e vida' },
  { key: 'branco', nome: 'Branco', significado: 'Paz e pureza' },
  { key: 'azul', nome: 'Azul', significado: 'Confiança e serenidade' },
] as const;
