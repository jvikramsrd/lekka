// Reads a photo of the group's paper book, so that nobody has to type in every member.
// Sarvam's Document AI finds the rows. Whatever it read is only a draft: a person checks
// it against the page before it is saved, and public/js/page.js checks it against the
// page's own totals.
import { tidy } from '../public/js/langs.js';

const money = (description) => ({ type: 'number', description });
export const PAGE = {
  type: 'object',
  properties: {
    members: {
      type: 'array', description: 'One item for each member row of the table, from top to bottom. Leave out the heading and the total row.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'The member’s name exactly as it is written, in the script it is written in. Not the serial number.' },
          usual: money('What she saves at each meeting, in rupees, if the page has such a column'),
          saved: money('Her total savings so far, in rupees'),
          owes: money('The loan she still has to repay, in rupees. 0 where the page shows a dash or nothing'),
          instalment: money('Her loan instalment for each meeting, in rupees, if the page has such a column'),
        },
      },
    },
    total_saved: money('The total at the foot of the savings column, as written on the page. Do not work it out.'),
    total_owes: money('The total at the foot of the loan column, as written on the page. Do not work it out.'),
    cash: money('Cash in the box, if the page says it'),
  },
};
export const RULES = 'This is a page from the account book of a women’s savings group in India. Copy what is written. Never add up, correct or guess a number: if a number cannot be read, leave it out.';

const KEYS = ['usual', 'saved', 'owes', 'instalment'];
const amount = (v) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 10_000_000 ? v : null);
// What Document AI returned, with anything that is not a name or a whole number of rupees
// taken out. sure is its own confidence, from 0 to 1.
export function pageFrom({ result, annotations }) {
  const notes = annotations?.members ?? []; const conf = (a) => (typeof a?.confidence === 'number' ? a.confidence : 0);
  const members = (Array.isArray(result?.members) ? result.members : []).slice(0, 25).map((m, i) => {
    const row = { name: tidy(String(m?.name ?? '')).trim().slice(0, 40), sure: { name: conf(notes[i]?.name) } };
    for (const k of KEYS) { row[k] = amount(m?.[k]); row.sure[k] = conf(notes[i]?.[k]); }
    return row;
  }).filter((m) => m.name);
  return { members, totals: { saved: amount(result?.total_saved), owes: amount(result?.total_owes) }, cash: amount(result?.cash) };
}
