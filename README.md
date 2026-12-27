# Zappe le riddim

Tourne la tête pour changer d'artiste sur le même riddim. Au centre, l'instru seule.

## Lancer

```
npm install
npm run dev
```

La caméra marche sur `localhost` et en HTTPS. Pour tester sur un téléphone, passe par l'adresse Netlify.

## Mettre en ligne

Sur Netlify, importe le dépôt GitHub. Les réglages sont déjà dans `netlify.toml`.

## Ajouter un riddim

1. Prépare des extraits au même tempo, qui commencent tous sur le premier temps.
2. Dépose-les dans `public/media/<riddim>/`. Chaque version a un `.mp3` et un `.mp4` du même nom, sans son dans la vidéo.
3. Ajoute un bloc dans `src/riddims.js`, avec la durée exacte de la boucle.

Dès qu'il y a deux riddims, des flèches apparaissent dans le menu pour choisir.

## Réglages

Dans `src/riddims.js` : `HEAD` pour la sensibilité de la tête, `CLIP_COLOR` pour passer les clips en couleur.

## Fichiers

- `src/main.js` : menu, zapping, enchaînement
- `src/shaders.js` : neige, zapping, tube cathodique
- `src/tv.js` : rendu WebGL
- `src/screen.js` : texte affiché dans le tube
- `src/audio.js` : lecture synchronisée
- `src/face.js` : suivi de la tête (MediaPipe)
