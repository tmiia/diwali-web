// Pour ajouter un riddim : dépose ses fichiers dans public/media/<nom>/ et copie un bloc ci-dessous.
//
// left / right : versions jouées tête à gauche / tête à droite.
//   S'il y en a plusieurs d'un côté, chaque nouveau zap passe à la suivante.
// loop : durée de la boucle en secondes. Toutes les pistes doivent partir sur le même temps, au même tempo.
export const RIDDIMS = [
  {
    name: 'Diwali',
    credit: 'Lenky, créé en 1998',
    loop: 38.325, // 16 mesures
    audio: '/media/diwali/instru.mp3',
    left: [
      { artist: 'Sean Paul', title: 'Get Busy', src: '/media/diwali/sean-paul-get-busy' },
      { artist: 'Wayne Wonder', title: 'No Letting Go', src: '/media/diwali/wayne-wonder-no-letting-go' },
    ],
    right: [
      { artist: 'Danny English & Egg\u00a0Nog', title: 'Party Time', src: '/media/diwali/danny-english-egg-nog-party-time' },
      { artist: 'Lumidee', title: 'Never Leave You', src: '/media/diwali/lumidee-never-leave-you' },
    ],
  },
];

// Rotation de la tête, en degrés : au-delà de enter on zappe, en dessous de exit on revient au centre.
export const HEAD = { enter: 17, exit: 10 };

// Volume de l'instru seule, de 0 à 1. Les versions avec artiste sont à 1.
export const INSTRU_VOLUME = 0.55;

// 0 : clips en noir et blanc. 1 : en couleur.
export const CLIP_COLOR = 0;
