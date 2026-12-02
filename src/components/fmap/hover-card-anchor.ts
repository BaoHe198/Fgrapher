// Where a spot's hover card opens, relative to its dot. No imports: the map
// engine is only described here, so this can be tested without it.

// The hover card's size, as drawn by FmapPlaceHoverCard (w-64, a 3:2 photo
// block and up to six lines of text), plus the room it needs to clear the
// dot.
export const HOVER_CARD = { width: 258, height: 340, clearance: 30 };

export type HoverCardAnchor =
  | "top"
  | "bottom"
  | "left"
  | "right"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

/**
 * Which side of a dot its hover card opens on, so the whole card stays
 * inside the map (the map clips whatever leaves it). MapLibre's own choice
 * is made before the card has its photos, when it measures as empty, and it
 * never tries the sides: on a laptop the map is about 550px tall, and a
 * 340px card fits neither above nor below a dot near the middle.
 *
 * The answer names the corner or edge of the card that touches the dot:
 * "bottom" puts the card above the dot, "left" puts it to the dot's right.
 *
 * `point` is the dot's position inside the map, `map` the map's size.
 */
export function hoverCardAnchor(
  point: { x: number; y: number },
  map: { width: number; height: number },
): HoverCardAnchor {
  const needed = HOVER_CARD.height + HOVER_CARD.clearance;
  const half = HOVER_CARD.width / 2 + 8;
  const above = point.y >= needed;
  const below = map.height - point.y >= needed;
  if (!above && !below) return point.x < map.width / 2 ? "left" : "right";
  if (point.x < half) return above ? "bottom-left" : "top-left";
  if (point.x > map.width - half) return above ? "bottom-right" : "top-right";
  return above ? "bottom" : "top";
}
