import type { CardDef } from "../core/graph";

const custom = import.meta.glob<string>("../../assets/emoji/custom/*.png", {
  eager: true,
  query: "?url",
  import: "default",
});
const noto = import.meta.glob<string>("../../assets/emoji/noto-3d/*.png", {
  eager: true,
  query: "?url",
  import: "default",
});

function byName(files: Record<string, string>, dir: string) {
  const map = new Map<string, string>();
  for (const [path, url] of Object.entries(files)) {
    map.set(path.slice(path.indexOf(dir) + dir.length, -".png".length), url);
  }
  return map;
}

const customUrls = byName(custom, "/custom/");
const notoUrls = byName(noto, "/noto-3d/");

/** noto files are named by codepoints */
function codepointName(emoji: string) {
  return [...emoji]
    .map((c) => c.codePointAt(0)!.toString(16))
    .filter((cp) => cp !== "fe0f") // remove variations
    .join("-");
}

/** prefer custom emoji, fallback to noto emoji */
export function emojiImage(card: CardDef): string | undefined {
  return customUrls.get(card.id) ?? notoUrls.get(codepointName(card.emoji));
}
