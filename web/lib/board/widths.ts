/** Advance widths of Shantell Sans Bold per 1000 units, so that labels are measured the same in every browser and in tests. */
const chars =
  " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~’‘“”·×–—…€£→←éöü°½§";
const widths = [
  344, 300, 522, 991, 700, 977, 690, 277, 483, 473, 509, 700, 304, 519, 311, 430, 700, 455, 700, 700, 700, 625, 700, 700, 700, 700, 310, 308, 700, 700, 700, 521, 909, 767, 622, 614, 706, 664, 587, 802, 719, 561, 635, 682, 540, 1027, 792, 740, 627, 768, 739, 572, 623, 684, 704, 994, 665, 620, 639, 501, 430, 501, 610, 700, 352, 683, 624, 530, 690, 600, 403, 649, 669, 306, 292, 652, 347, 911, 665, 650, 598, 627, 537, 527, 486, 636, 608, 905, 572, 611, 621, 545, 334, 545, 700, 272, 259, 543, 545, 347, 700, 700, 1000, 885, 700, 700, 700, 700, 600, 650, 636, 603, 1388, 595,
];
const table = new Map(widths.map((w, i) => [chars[i], w]));
export function textWidth(text: string, size: number) {
  let sum = 0;
  for (let i = 0; i < text.length; i++) sum += table.get(text[i]) ?? 620;
  return (sum * size) / 1000;
}
/** Lines no wider than `width`. A line break in the text is kept. */
export function wrap(text: string, size: number, width = Infinity) {
  return text.split('\n').flatMap((part) => {
    const lines: string[] = [];
    let line = '';
    for (const word of part.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && textWidth(next, size) > width) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    return [...lines, line];
  });
}
