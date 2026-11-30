// Cat skins. Every skin shares the yellow cat's outline and Cubism rig, so a
// skin only swaps textures and colours. rig/prepare-desk-art.py generates the
// textures. Keep the ids and names in sync with `SKINS` in main.cjs.

const ink = [0.035, 0.024, 0.024];

export const skins = {
  yellow: {
    id: 'yellow',
    name: '小黄',
    portrait: './assets/yellow-cat.png',
    texture: './assets/yellow-cat-base.png',
    gaze: './assets/yellow-cat-gaze.png',
    // Solid black pupils: the iris colours match the ink and there is no glint.
    eyes: { iris: ink, irisRim: ink, glint: 0 },
    paws: { fur: '#fcc201', furMarks: '#99680a', points: null },
  },
  siamese: {
    id: 'siamese',
    name: '暹暹',
    portrait: './assets/siamese-cat.png',
    texture: './assets/siamese-cat-base.png',
    gaze: './assets/siamese-cat-gaze.png',
    // Sapphire irises with a darker rim around a slit pupil.
    eyes: { iris: [0.38, 0.66, 0.9], irisRim: [0.13, 0.33, 0.6], glint: 1 },
    // Cream arms with seal-brown mitts.
    paws: { fur: '#f7ead2', furMarks: '#a8865f', points: '#56392c' },
  },
};

export const defaultSkin = 'yellow';

export function getSkin(id) {
  return skins[id] ?? skins[defaultSkin];
}
