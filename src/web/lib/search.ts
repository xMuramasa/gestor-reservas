import type { Item } from "./board.ts";

type Searchable = Pick<Item, "name" | "category" | "metadata">;

/** "N.º de serie" -> "nodeserie": no accents, case or punctuation, so "mbp0141" finds "MBP-0141". */
const simplify = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\d]/gu, "");

const wordsOf = (text: string) => text.split(/\s+/).map(simplify).filter(Boolean);

/** Whether `word` starts with `typed` after fixing one wrong, missing, extra or swapped letter. */
function startsWithOneTypo(word: string, typed: string): boolean {
  let i = 0;
  while (i < typed.length && word[i] === typed[i]) i += 1;
  const isSwapped = typed[i] === word[i + 1] && typed[i + 1] === word[i];
  return (
    word.slice(i + 1).startsWith(typed.slice(i + 1)) ||
    word.slice(i + 1).startsWith(typed.slice(i)) ||
    word.slice(i).startsWith(typed.slice(i + 1)) ||
    (isSwapped && word.slice(i + 2).startsWith(typed.slice(i + 2)))
  );
}

/** Codes must match exactly: a "close" serial number or plate is a different item. */
const mayHaveTypo = (typed: string) => typed.length >= 4 && !/\d/.test(typed);

/** How many typed words needed a correction, or null when one of them is nowhere in the item. */
function typosNeeded(item: Searchable, typedWords: string[]): number | null {
  const texts = [item.name, ...item.metadata.flatMap(({ label, value }) => [label, value])];
  const words = texts.flatMap(wordsOf);
  let typos = 0;
  for (const typed of typedWords) {
    if (words.some((word) => word.includes(typed))) continue;
    if (!mayHaveTypo(typed) || !words.some((word) => startsWithOneTypo(word, typed))) return null;
    typos += 1;
  }
  return typos;
}

/** Items of the category (empty for all) that contain every typed word, exact matches first. */
export function searchItems<T extends Searchable>(items: T[], query: string, category = ""): T[] {
  const typedWords = wordsOf(query);
  return items
    .filter((item) => category === "" || item.category === category)
    .map((item) => ({ item, typos: typosNeeded(item, typedWords) }))
    .filter((match) => match.typos !== null)
    .sort((a, b) => Number(a.typos) - Number(b.typos))
    .map((match) => match.item);
}
