// The paper page checks itself. Most pages have a total at the foot of a column, so the
// amounts that were read have to add up to it. If they do not, this finds the rows where
// one misread digit would explain the whole gap.
export const oneDigit = (a, b) => {
  const x = String(a); const y = String(b); if (a === b || a < 0 || b < 0 || x.length !== y.length) return false;
  let d = 0; for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) d++; return d === 1;
};
export function checkColumn(values, total) {
  const sum = values.reduce((n, v) => n + (v ?? 0), 0);
  if (total == null) return { state: 'none', sum };
  if (sum === total) return { state: 'right', sum, total };
  const gap = total - sum;
  const rows = values.flatMap((v, i) => (v == null || oneDigit(v, v + gap) ? [i] : []));
  return { state: 'wrong', sum, total, gap, rows, foot: oneDigit(sum, total) };
}
