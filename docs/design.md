# Lekka: design

**Problem.** Women's savings groups in India keep their accounts by hand. One wrong line and the cash box disagrees with the book, and nobody knows whose line it is.

**What it does.** Records the whole meeting, writes the ledger, and when the counted cash does not match, works out which amount was probably misheard and asks one member one question at a time.

**Not doing.** Dictated entries confirmed one by one (others do that). Moving real money. Telling people apart by voice: tested on 25 Dec 2026 with seven similar voices, and it did not work.

## Rules
1. No amount changes unless a person agrees to it.
2. No language model writes a number or adds one up. They only say who, what for, and what a question is about.
3. If nothing explains the gap, or six answers have not settled it, say so and ask for a recount. Never force the book to balance.
4. The cash count can only catch wrong amounts. A wrong name leaves the total the same, so names and columns are checked separately, and each member hears her own line read back.

## Parts
- `public/js/numbers.js`: how amounts sound in Telugu and Hindi, so 120 and 20 are close and 120 and 700 are not.
- `public/js/balance.js`: the exact chance of every possible amount, given the counted cash, and the question worth asking next.
- `public/js/segment.js`: cuts a long recording at pauses into pieces Saaras can take.
- `public/js/amounts.js`: finds the amounts in what was heard. No model does this, because 105B sometimes invented one.
- `lib/ledger.js`: Prism and a plain rule each say whose amount it was and what for. If they disagree, a person is asked. 105B only works out what a member's spoken question is about.
- `public/js/book.js`: the book as a list of amounts heard plus decisions people made, so nothing heard is ever lost.
- `server.js`: passes sound and text to Sarvam, stores nothing. The book lives in the browser.

## Approaches considered
- **Whole meeting, then questions (chosen).** Hardest, and nobody has to stop and dictate.
- **Confirm every entry as it is said.** Safer, slower, and already done by Koottam.
- **Wait for the batch job at the end.** Its speaker labels were the reason to use it, and they failed.

## Loud rooms (25 Dec 2026)
Most failures were lost names and lost turns, not misheard numbers. Tried on meetings 21 to 30 at 2 dB:
- **Names and payment words as `keyterms`:** kept. Fewer names and amounts missed, and no more invented.
- **Shorter pieces (3.5 to 8 seconds):** dropped. Missed 34 amounts instead of 11.
- **Amounts found only in the second hearing:** dropped. Rare (11 in 48 meetings), and only 5 were real.
