// Built frames are cached per recipe; building integrates the whole axis.
import type { TrackRecipe } from "./recipe";
import { TrackFrame } from "./frame";

const cache = new Map<string, TrackFrame>();

export function frameFor(recipe: TrackRecipe): TrackFrame {
  let f = cache.get(recipe.id);
  if (!f) {
    f = new TrackFrame(recipe);
    cache.set(recipe.id, f);
  }
  return f;
}
