/** The board's colours for pictures drawn outside the page (tests and contact sheets). On the site they come from components/theme.css. */
type Theme = Record<string, string>;
const mix = (a: string, b: string, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const names = ['blue', 'olive', 'plum', 'green', 'violet', 'clay', 'teal', 'rose', 'gold'];
const make = (o: Theme, line: string[], wash: string[], deep: string[], k: number): Theme => ({ ...o, ...Object.fromEntries(names.flatMap((n, i) => [[`l-${n}`, line[i]], [`w-${n}`, mix(wash[i], line[i], k)], [`d-${n}`, deep[i]]])) });
export const themes = {
  light: make({ ink: '#2e2924', board: '#fdfbf7', page: '#f4ede1', grey: '#cbc2b3', hair: '#4b443c', shade: '#d3ccc0', muted: '#7a7064', tint: '#e6dccc', yes: '#165036', no: '#925c30' },
    ['#44779e', '#697033', '#93608d', '#397054', '#69619d', '#925c30', '#205c68', '#9a6669', '#b98a2c'], ['#d2dfe9', '#dee3c8', '#ebdae5', '#d3e5da', '#dfdeec', '#f1dbcb', '#d1e4e3', '#eedcd8', '#f3e2b6'], ['#194868', '#434812', '#5a3456', '#165036', '#423c69', '#613816', '#094c58', '#623437', '#433210'], 0.17),
  dark: make({ ink: '#e8e3da', board: '#18181b', page: '#101011', grey: '#56565d', hair: '#77716a', shade: '#4c4c53', muted: '#aea9a0', tint: '#0c0c0e', yes: '#b1d9bf', no: '#dda37c' },
    ['#76a2c5', '#98a565', '#b085aa', '#89bd9c', '#9e96d0', '#dda37c', '#84c6cf', '#c08a8c', '#e2c17c'], ['#1a262f', '#242619', '#2b2129', '#1c2820', '#242230', '#2d221a', '#1a2729', '#2b2122', '#272116'], ['#afd3ef', '#ced2a9', '#e4c1df', '#b1d9bf', '#cdc8f0', '#ebc5ac', '#a4d9e0', '#f0c0c2', '#ebd9ac'], 0.36),
};
export type ThemeName = keyof typeof themes;
/** What a faint drawing looks like: a light outline, no wash. */
const faint = (t: Theme): Theme => ({ ...t, ink: t.grey, hair: t.board, shade: t.board, muted: t.grey, tint: t.board, yes: t.grey, no: t.grey, ...Object.fromEntries(names.flatMap((n) => [[`w-${n}`, t.board], [`l-${n}`, t.grey], [`d-${n}`, t.grey]])) });
/** Replaces the colour variables with real colours. Groups marked b-faint use the faint set. */
export function paint(markup: string, theme: ThemeName): string {
  const full = themes[theme], light = faint(full);
  const swap = (part: string, t: Theme) => part.replace(/var\(--b-([\w-]+)\)/g, (_, n: string) => t[n] || '#ff00ff');
  // A faint item is one top-level group between two markers, so no parser is needed.
  return markup.split('<!--faint-->').map((part, i) => swap(part, i % 2 ? light : full)).join('');
}
export const faintVariables = names;
