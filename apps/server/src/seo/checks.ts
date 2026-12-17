import { MAX_DESCRIPTION_CHARS, MAX_NAME_CHARS, MIN_NAME_CHARS, type SeoWarningCode } from "@cucbong/core";
import { appendShopInfo } from "./shop-info";

export interface SeoProblem {
  code: SeoWarningCode;
  // A precise sentence the AI can act on ("name is 134 characters, maximum 120, remove 14").
  message: string;
}

// Hard errors are what Shopee refuses (the AI's save is rejected); soft warnings are shop conventions
// or heuristics (saved and shown). See decision D11 in docs/plan/M2-SEO-CONTENT.md.
export interface SeoCheckResult {
  hard: SeoProblem[];
  soft: SeoProblem[];
}

// A shop choice, not a Shopee rule: the sources list banned products, not banned words.
// Matched as whole words, ignoring case and diacritics.
const BANNED_WORDS = ["nhái", "fake", "hàng giả", "best", "số 1", "số một", "no.1", "number 1", "tốt nhất", "rẻ nhất"];

const MIN_HASHTAGS = 3;
const MAX_HASHTAGS = 5;
const MAX_WORD_REPEATS_IN_NAME = 2;
const MIN_KEYWORD_LENGTH = 3;
// Common Vietnamese words that repeat naturally ("cho nữ", "cho bé").
const NAME_STOP_WORDS = new Set(["cho", "và", "của", "với", "các", "một", "những", "có", "không", "được"]);
// Letters, digits, marks, space and - , . ( ) / + % are allowed in a name. A guess: Shopee does not publish the set.
const NAME_FORBIDDEN_CHARS = /[^\p{L}\p{N}\p{M} \-,.()/+%]/u;
const HAN_OR_CJK_PUNCTUATION = /[\p{Script=Han}\u3000-\u303F\uFF00-\uFFEF]/u;
const MIN_LETTERS_FOR_CAPS_CHECK = 6;

// Same unit as the schema's `.max()`: UTF-16 length of the trimmed, composed text.
const length = (text: string) => text.trim().normalize("NFC").length;

// Lower case without diacritics, so "nhái", "NHAI" and "Nhai" are the same word.
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function checkSeoContent(content: { name: string; description: string }, shopInfoBlock?: string): SeoCheckResult {
  const name = content.name.trim().normalize("NFC");
  const description = content.description.trim().normalize("NFC");
  const hard: SeoProblem[] = [];
  const soft: SeoProblem[] = [];

  const missing = [!name && "tên", !description && "mô tả"].filter(Boolean);
  if (missing.length > 0) hard.push({ code: "missing_field", message: `Thiếu ${missing.join(" và ")}: không được để trống.` });

  if (HAN_OR_CJK_PUNCTUATION.test(`${name}\n${description}`)) {
    hard.push({ code: "contains_chinese", message: "Còn chữ hoặc dấu câu tiếng Trung trong tên hoặc mô tả: hãy viết lại hoàn toàn bằng tiếng Việt." });
  }

  const nameLength = length(name);
  if (nameLength > MAX_NAME_CHARS) {
    hard.push({
      code: "name_too_long",
      message: `Tên dài ${nameLength} ký tự, tối đa ${MAX_NAME_CHARS}: cần bớt ${nameLength - MAX_NAME_CHARS} ký tự.`,
    });
  } else if (name && nameLength < MIN_NAME_CHARS) {
    hard.push({ code: "name_too_short", message: `Tên chỉ ${nameLength} ký tự, tối thiểu ${MIN_NAME_CHARS}: cần thêm ${MIN_NAME_CHARS - nameLength} ký tự.` });
  }

  const fullLength = length(appendShopInfo(description, shopInfoBlock));
  if (fullLength > MAX_DESCRIPTION_CHARS) {
    const blockNote = shopInfoBlock?.trim() ? " (đã tính cả khối thông tin shop do hệ thống thêm vào cuối)" : "";
    hard.push({
      code: "description_too_long",
      message: `Mô tả dài ${fullLength} ký tự${blockNote}, tối đa ${MAX_DESCRIPTION_CHARS}: cần bớt ${fullLength - MAX_DESCRIPTION_CHARS} ký tự.`,
    });
  }

  const banned = findBannedWords(`${name}\n${description}`);
  if (banned.length > 0) {
    soft.push({ code: "banned_word", message: `Có từ nên tránh: ${banned.join(", ")}. Hãy bỏ hoặc thay bằng cách nói trung tính.` });
  }

  const hashtagCount = countHashtags(description);
  if (description && (hashtagCount < MIN_HASHTAGS || hashtagCount > MAX_HASHTAGS)) {
    soft.push({ code: "bad_hashtags", message: `Có ${hashtagCount} hashtag, cần từ ${MIN_HASHTAGS} đến ${MAX_HASHTAGS} hashtag liên quan ở cuối mô tả.` });
  }

  const repeated = findRepeatedWords(name);
  if (repeated.length > 0) {
    soft.push({
      code: "keyword_stuffing",
      message: `Tên lặp từ khóa quá ${MAX_WORD_REPEATS_IN_NAME} lần: ${repeated.join(", ")}. Mỗi từ khóa chính chỉ nên xuất hiện một lần, hãy thay bằng từ đồng nghĩa.`,
    });
  }

  if (name && hasBadNameChars(name)) {
    soft.push({ code: "bad_name_chars", message: "Tên có emoji, ký hiệu trang trí hoặc dấu câu không nên dùng, hoặc viết hoa toàn bộ: chỉ dùng chữ, số và - , . ( ) / + %." });
  }

  return { hard, soft };
}

function findBannedWords(text: string): string[] {
  const folded = fold(text);
  return BANNED_WORDS.filter((word) => {
    const pattern = escapeRegExp(fold(word)).replace(/ /g, "\\s+");
    return new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "u").test(folded);
  });
}

// Distinct hashtags: repeating one does not make several.
function countHashtags(description: string): number {
  const tags = description.toLowerCase().match(/#[\p{L}\p{N}_]+/gu) ?? [];
  return new Set(tags).size;
}

function findRepeatedWords(name: string): string[] {
  const counts = new Map<string, number>();
  for (const word of name.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []) {
    if (word.length < MIN_KEYWORD_LENGTH || NAME_STOP_WORDS.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts].filter(([, count]) => count > MAX_WORD_REPEATS_IN_NAME).map(([word]) => word);
}

function hasBadNameChars(name: string): boolean {
  if (NAME_FORBIDDEN_CHARS.test(name)) return true;
  const letters = name.match(/\p{L}/gu) ?? [];
  const hasLowercase = letters.some((letter) => letter !== letter.toUpperCase());
  return letters.length >= MIN_LETTERS_FOR_CAPS_CHECK && !hasLowercase;
}
