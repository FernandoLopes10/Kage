// Escala de poder do Kage: 18 estágios, 6 classes, 1 personagem por anime.
// Ordem fixa definida no design (não segue ranking externo). Edite os nomes livremente.
export const CHARACTERS = [
  { stage: 1, name: 'Figurante', anime: '' },
  { stage: 2, name: 'Kenichi', anime: 'Kenichi: O Discípulo Mais Forte' },
  { stage: 3, name: 'Ippo', anime: 'Hajime no Ippo' },
  { stage: 4, name: 'Baki', anime: 'Baki' },
  { stage: 5, name: 'Eren', anime: 'Attack on Titan' },
  { stage: 6, name: 'Tanjiro', anime: 'Demon Slayer' },
  { stage: 7, name: 'Deku', anime: 'My Hero Academia' },
  { stage: 8, name: 'Asta', anime: 'Black Clover' },
  { stage: 9, name: 'Gojo', anime: 'Jujutsu Kaisen' },
  { stage: 10, name: 'Ichigo', anime: 'Bleach' },
  { stage: 11, name: 'Meliodas', anime: 'Nanatsu no Taizai' },
  { stage: 12, name: 'Naruto', anime: 'Naruto' },
  { stage: 13, name: 'Luffy', anime: 'One Piece' },
  { stage: 14, name: 'Sung Jin-Woo', anime: 'Solo Leveling' },
  { stage: 15, name: 'Rimuru', anime: 'Tensura' },
  { stage: 16, name: 'Goku', anime: 'Dragon Ball' },
  { stage: 17, name: 'Saitama', anime: 'One Punch Man' },
  { stage: 18, name: 'Shadow', anime: 'The Eminence in Shadow' },
];

export const CLASSES = ['E', 'D', 'C', 'B', 'A', 'S'];

// Meses de Disciplina na Classe B+ exigidos para cada estágio da Classe S (contagem zera a cada estágio).
export const S_MONTHS = { 16: 1, 17: 2, 18: 3 };
