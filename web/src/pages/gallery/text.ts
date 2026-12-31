// Small wording helpers of the Gallery: numbers and dates as the released app writes them.
import { timeFormat } from "d3";

/** 1 → "1 prompt", 3 → "3 prompts", 1384 → "1,384 prompts" */
export const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
export const day = timeFormat("%b %-d, %Y");
export const month = timeFormat("%b %Y");
