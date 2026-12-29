(function () {
  "use strict";

  const columns = 4;
  const size = 12;
  const wideTiles = new Set(["calendar", "pinned-posts", "reading", "pets"]);
  const span = key => wideTiles.has(key) ? 2 : 1;

  function fits(tiles, index, key) {
    const width = span(key);
    return Number.isInteger(index) && index >= 0 && index < size &&
      index % columns + width <= columns &&
      !(index % columns && tiles[index - 1] && span(tiles[index - 1].key) === 2) &&
      (width === 1 || !tiles[index + 1]);
  }

  function normalize(tiles, isAllowed) {
    const result = Array(size).fill(null);
    const used = new Set();
    for (let index = 0; index < size; index++) {
      const tile = tiles[index];
      if (!tile || !isAllowed(tile.key) || used.has(tile.key) || !fits(result, index, tile.key)) continue;
      result[index] = { key: tile.key, color: tile.color === true };
      used.add(tile.key);
    }
    return result;
  }

  function place(tiles, index, key) {
    const source = tiles.findIndex(tile => tile?.key === key);
    if (source === index) return tiles;
    const next = [...tiles];
    const previous = next[index];
    if (source >= 0) next[source] = null;
    next[index] = null;
    if (!fits(next, index, key)) return null;
    next[index] = source >= 0 ? tiles[source] : { key, color: false };
    if (source >= 0 && previous) {
      if (!fits(next, source, previous.key)) return null;
      next[source] = previous;
    }
    return next;
  }

  const grid = { columns, size, span, normalize, place };
  if (typeof module !== "undefined" && module.exports) module.exports = grid;
  else window.NamecardGrid = grid;
})();
