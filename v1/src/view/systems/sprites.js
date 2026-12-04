// Sprite system: paints recipe sprites (data/view/sprites.json) into cached canvases.

export function createSprites(spriteData) {
  const cache = new Map();
  function paint(recipe) {
    const c = document.createElement('canvas');
    c.width = recipe.w; c.height = recipe.h;
    const g = c.getContext('2d');
    for (const [x, y, w, h, col] of recipe.ops) { g.fillStyle = col; g.fillRect(x, y, w, h); }
    return c;
  }
  return {
    get(type) {
      if (!cache.has(type)) {
        const recipe = spriteData.sprites[type];
        cache.set(type, recipe ? paint(recipe) : null);
      }
      return cache.get(type);
    },
    avatarOptions: spriteData.avatars.options,
  };
}
