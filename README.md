# Lekka (లెక్క)

**The cash box knows somebody's amount is wrong. Lekka works out whose.**

Lekka listens to a women's savings group's meeting and writes the account book. When the counted cash does not match, it finds the amount it most likely misheard and asks that one member one question.

![₹100 too much in the box. Lekka asks Padma whether her interest was 20 or 120](docs/front.jpg)

Built for the Sarvam Year-End Hackathon, track: Save More Money.

## Why

About 10 crore rural households in India belong to 92 lakh women's savings groups ([Ministry of Rural Development, July 2026](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287316)). They meet, pool cash, lend it to each other, and write it all in a book by hand. If one line is wrong, the box and the book disagree, and nobody knows whose line it is.

Speech recognition alone does not fix this. In a noisy room it hears "noota iravai" (120) as "iravai" (20). But a savings group has something most speech apps lack: **a hard fact to check against.** The cash is in the box, and it can be counted.

## What happens

1. Put a phone in the middle and hold the meeting as usual. Nobody dictates.
2. Lekka fills in the group's own collection sheet: savings, instalments, interest, fines and loans.
3. Someone counts the cash and types the total.
4. If it doesn't match, Lekka shades the amounts in doubt, plays the moment it was said, and asks: *"Padma, was your interest ₹20 or ₹120?"* She can tap or answer by voice.
5. Corrections are struck through in red, as in a paper book. Each member can hear her own line read aloud, so she need not be able to read it.

**No amount changes unless a person agrees.** If no misheard amount explains the gap, or six answers have not settled it, Lekka says so and asks for a recount. It never forces the book to balance.

## How it finds the wrong amount

- **How amounts sound** (`public/js/numbers.js`). Every amount is spelt the way it is said in Telugu or Hindi, and compared by sounds and lost words. 120 is close to 20, and 60 is close to 20 (aravai, iravai). 750 is close to neither.
- **What the cash proves** (`public/js/balance.js`). For each line there is a list of amounts it could really have been, each with a chance. Opening cash plus all the true amounts must equal the count. The solver works out exactly how likely every amount is, given that. No model is involved, and the tests check it against trying every combination.
- **What to ask** (`nextQuestion`). It asks about the line with the most doubt left, because that answer settles the most.

The cash cannot show a wrong *name*, since the total stays the same. So names and kinds are checked separately, and a person is asked when the checks disagree.

## Where each Sarvam model is used

| Model | Job |
|---|---|
| Saaras v4 | Hears every piece twice: `transcribe` writes digits, `verbatim` writes the spoken words. When they differ, both amounts are kept as possibilities. Word times let you replay the exact moment |
| Sarvam Prism | Whose money it was and what kind, with a chance for each. Also matches a spoken answer to the amounts offered |
| Sarvam 105B | Understands a member's own question, such as "how much does Padma still owe?". The figures are then read from the book |
| Bulbul v3 | Asks the question aloud and reads each member's line to her |

No language model writes a number or adds one up. Code finds the amounts in the transcript, so one can be misheard but never made up.

## How well it works

Measured on 25 December 2026 on the live API: made-up Telugu meetings of ten members with known amounts, spoken by computer voices, with five other voices talking over them. "Right" means every amount, name and kind in the whole book is right.

| | As first written | After name checks | After the cash count | Questions per meeting |
|---|---|---|---|---|
| Crowd 6 dB quieter than the speaker | 3 of 10 | 5 of 10 | **10 of 10** | 3.2 name checks, 0.6 cash |
| Crowd 2 dB quieter (loud) | 0 of 10 | 1 of 10 | **4 of 10** | 3.2 name checks, 3.0 cash |

These ten meetings (numbers 21 to 30, 232 payments) were made after the design was finished and never used to change it.

**In a loud room it is not good enough yet.** Of the six it missed at 2 dB, four ended in a recount, which is the safe way to fail. The other two balanced with a payment under the wrong member's name, which the cash cannot see. After this test we made the last screen name any member whose expected payment was never heard. That would point at one of those two. We have not measured it.

Please read these with care:

- The voices are synthetic and the meetings follow a few sentence patterns. Real groups interrupt, joke and argue. **It has not been tried with a real group yet.**
- The simulated member always answers truthfully and corrects everything about the line she is asked about.
- Meetings used during development scored better in loud noise (7 of 8 at 2 dB) than these did, so trust the table and not a demo.

Two things we measured and dropped. **Telling members apart by voice:** with seven similar voices the speaker labels were unusable. **105B for names:** it named the right member in 48 to 69 of 115 cases against Prism's 97, and leaving its vote out made slightly more books right.

## Run it

Needs Node 20.12 or newer. There is nothing to install.

```sh
cp .env.example .env     # paste your key from https://indus.sarvam.ai
npm run dev              # http://localhost:3000
npm test
npm run eval -- 6 11,12,13    # noise level, meeting numbers. Uses credits
npm run sample           # makes the sample meeting again. Needs ffmpeg
```

Without a key the sample meeting still works. To deploy, use the `Dockerfile` or `render.yaml` and set `SARVAM_API_KEY`. Phones only allow the microphone on `https`.

## Privacy

- The book stays in the browser. The server stores nothing.
- The meeting's sound passes through the server to Sarvam to be written down, and is never saved to disk. It stays in the page until you close it.
- Everyone in the room is recorded, so ask them first.

## Limits

- Two mistakes that cancel out leave the total right, and the cash cannot see them. Nor can it see a wrong name that both name checks agree on. That is why each member should hear her line.
- Members' names must be typed in Telugu or Hindi script once, when the group is set up.
- Hindi works in small checks but has not been measured on whole meetings.
- The Telugu and Hindi that Lekka speaks (`public/js/phrases.js`) still needs a native speaker's review.
- [Koottam](https://devpost.com/software/koottam) also keeps a savings group's book by voice, with each entry dictated and confirmed. It is the safer choice when a secretary is happy to dictate.

## Licences

Code: MIT. Fonts: Anek Telugu and Tiro Devanagari, both under the SIL Open Font License.
