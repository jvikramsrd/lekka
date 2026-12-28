# Lekka (లెక్క)

**The cash box knows somebody's amount is wrong. Lekka works out whose.**

Lekka listens to a women's savings group's meeting and writes the account book. When the counted cash does not match, it finds the amount it most likely misheard and asks that one member one question, aloud, in her language.

[![₹100 too much in the box. Lekka works out that Padma's interest was probably 120, not 20, and asks her](docs/front.jpg)](https://cdn.jsdelivr.net/gh/jvikramsrd/lekka@aa21846/docs/demo.mp4)

**[Open Lekka](https://lekka-noml.onrender.com)** (on a free server, so the first visit can take a minute to wake it)

**[Watch the demo](https://cdn.jsdelivr.net/gh/jvikramsrd/lekka@aa21846/docs/demo.mp4)** (95 seconds): the sample meeting, with what Saaras really heard. Every voice in it is Bulbul, including Lekka asking in Telugu and Hindi. Answering by voice works on the live app but is not in the video.

Built for the Sarvam Year-End Hackathon, track: Save More Money.

**Try it in a minute:** press *Try it with your own voice*, pick one of 11 languages, and read three lines aloud. Then tell Lekka the box has ₹100 more than it should, and hear what it asks.

## Why

About 10 crore rural households in India belong to 92 lakh women's savings groups ([Ministry of Rural Development, July 2026](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287316)). They meet, pool cash, lend it to each other, and write it all in a book by hand. If one line is wrong, the box and the book disagree, and nobody knows whose line it is.

Speech recognition alone does not fix this. In a noisy room it hears "noota iravai" (120) as "iravai" (20). But a savings group has something most speech apps lack: **a hard fact to check against.** The cash is in the box, and it can be counted.

## What happens

1. Put a phone in the middle and hold the meeting as usual. Nobody dictates.
2. Lekka fills in the group's own collection sheet: savings, instalments, interest, fines and loans.
3. If a name or a payment was lost in the noise, Lekka asks whose it was, or asks the member to say her line again close to the phone.
4. Press *Talk it through* and put the phone down. Lekka asks for the cash total, says it back, and if it doesn't match shades the amounts in doubt and asks: *"Padma, was your interest 20 rupees or 120?"* It knows when she has finished speaking, so nobody presses anything. Every step can also be tapped.
5. Corrections are struck through in red, as in a paper book.
6. Each member can hear her own line read aloud, so she need not be able to read it. If she speaks another language than the group, she hears it in hers. The same line can be sent to her as a voice message.
7. Lekka writes the minutes in the group's language and in English, ready to print and sign. Closed meetings stay in a passbook, for the group or for one member.

**The first time,** nobody has to type in the group. Photograph the page of the paper book that lists the members, and Lekka fills in names, savings and loans, then checks its reading against the page's own totals.

**No amount changes unless a person agrees.** If no misheard amount explains the gap, or six answers have not settled it, Lekka says so and asks for a recount. It never forces the book to balance.

## Languages

Telugu, Hindi, Tamil, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia and English: every language that Saaras hears and Bulbul speaks.

A new language is more than a translation here, because Lekka has to know how its numbers *sound*. In Telugu, Tamil and Malayalam 20 and 60 differ by one sound. In Kannada it is 20 and 70. Hindi, Marathi, Bengali, Gujarati, Punjabi and Odia also have words for "one and a half hundred". `public/js/langs.js` builds every way of saying each amount, written joined or apart, and the tests read all of them back.

**Only Telugu has been measured on whole meetings.** `npm run voices` makes Bulbul say sample lines in each language, has Saaras write them down, and counts how many names and amounts survive.

On 28 December 2026 we ran a check like it on the live app. In each language Bulbul said five lines with 13 amounts, from 20 to 7,410, then answered Lekka's five kinds of question: the cash total, 20 or 120, yes, no, and whose it was. Every answer was understood in all 11 languages. Saaras got every amount right in both hearings, except one: in Kannada, Lekka could not read the way 83 was written in the second hearing. That spelling has since been added.

The first run found four things, now fixed. The worst was that Bulbul's Kannada voice, given digits, drops the end of a number and says 120 as "one hundred", so Lekka now writes Kannada numbers out as words. The others were spellings of numbers in Malayalam, Odia and English that Lekka could not read. These are clean computer voices in a silent room, the easiest case there is. The whole spoken conversation, from the cash count to the corrected book, was also run on the live app in Telugu and Tamil, with a computer voice in place of the microphone.

## How it finds the wrong amount

- **How amounts sound** (`public/js/numbers.js`). Every amount is spelt the way it is said in the group's language, and compared by sounds and lost words. 120 is close to 20, and in Telugu 60 is close to 20 (aravai, iravai). 750 is close to neither.
- **What the cash proves** (`public/js/balance.js`). For each line there is a list of amounts it could really have been, each with a chance. Opening cash plus all the true amounts must equal the count. The solver works out exactly how likely every amount is, given that. No model is involved, and the tests check it against trying every combination.
- **What to ask** (`nextQuestion`). It asks about the line with the most doubt left, because that answer settles the most.

The cash cannot show a wrong *name*, since the total stays the same. So names and kinds are checked separately, and a person is asked when the checks disagree.

## Reading the paper book

Setting up a group means copying every member's savings and loan out of the old book, which is slow and easy to get wrong. Sarvam's Document AI reads them from a photo instead. A page like this usually has a total at the foot of each column, so Lekka has a hard fact to check against here too (`public/js/page.js`): if the rows do not add up to the total, it outlines the amounts where one misread digit would explain the whole gap. Amounts it is unsure of are shaded. Nothing is saved until a person has checked it.

*Set up your group*, then *Try a sample page*, shows it on [a made-up page](public/sample/page.jpg). On the live app on 28 December 2026 it got all 10 names and all 30 amounts (usual saving, total saved and loan) right, and again when the same photo was shrunk to 900 pixels, darkened and tilted, or blurred. Shrunk, darkened, tilted and blurred all at once, it got one name wrong and no amounts. That page uses a font that looks like handwriting. **It has not been tried on a real handwritten book.**

## Where each Sarvam model is used

| Model | Job |
|---|---|
| Saaras v4 | Hears every piece twice, listening out for the members' names and payment words: `transcribe` writes digits, `verbatim` writes the spoken words. When they differ, both amounts are kept as possibilities. Word times let you replay the exact moment |
| Sarvam Prism | Whose money it was and what kind, with a chance for each. Also understands spoken answers: which amount, whose it was, and whether she agrees. Below 70% it counts as no answer, and Lekka asks again |
| Sarvam 105B | Understands a member's own question, such as "how much does Padma still owe?", and writes the minutes. The figures come from the book |
| Bulbul v4 Flash and v3 | Lekka's voice. v4 Flash where it has a voice made for conversation, v3 in the other languages |
| Document AI | Reads members, savings and loans from a photo of the paper book, with how sure it is of each |
| Transliteration | Names typed in English are written in the group's script, and in a member's own. Names read from the paper book are written in English letters |

In a meeting, no language model writes a number or adds one up. Code finds the amounts in the transcript, so one can be misheard but never made up. Amounts are taken out of the transcript before 105B sees it for the minutes, and any point it writes with a number in it is thrown away. Sentences with nothing in them but payments are left out, because given only those it made points up. 105B labels what each point is about, and code keeps only loans, absences, decisions, plans and problems. It can still get a detail wrong, such as what a loan is for, so a person reads the minutes before anyone signs.

## How well it works

Measured on 25 December 2026 on the live API: made-up Telugu meetings of ten members with known amounts, spoken by computer voices, with five other voices talking over them. "Right" means every amount, name and kind in the whole book is right.

| Meetings 31 to 40 | As first written | After name checks | After members repeat a line | After the cash count |
|---|---|---|---|---|
| Crowd 6 dB quieter than the speaker | 4 of 10 | 7 of 10 | 9 of 10 | **10 of 10** |
| Crowd 2 dB quieter (loud) | 0 of 10 | 0 of 10 | 5 of 10 | **10 of 10** |

That took 2.7 questions a meeting at 6 dB (2.2 name checks, 0.3 repeated lines, 0.2 about cash) and 5.7 at 2 dB (2.7, 1.7 and 1.3). These ten meetings (220 payments) were not looked at until the design was finished.

**What changed for loud rooms.** The first version got 4 of 10 right at 2 dB on meetings 21 to 30. We studied those failures, made the changes below, and then ran both versions on meetings 31 to 40. The first version got 6 of 10 right, once with a book that balanced but was wrong. The new one got 10 of 10, with fewer questions (5.7 against 6.8).

- Saaras is told the members' names and the words for payments (`keyterms`). On meetings 21 to 30 it then missed 11 names instead of 17 (of 120), and 11 amounts instead of 16 (of 242).
- A payment with no name heard is marked unknown. Before, it slid onto the line of whoever was named last.
- A member whose expected payment was never heard is asked to say her line again, close to the phone.

Please read these with care:

- The voices are synthetic and the meetings follow a few sentence patterns. Real groups interrupt, joke and argue. **It has not been tried with a real group yet.**
- The simulated member always answers truthfully, and when she repeats her line it is taken as heard perfectly.
- In these meetings everyone comes, saves, and pays interest with her instalment. In a real group some do not, so Lekka will ask some questions it did not need to.
- Ten meetings is a small test. Ten out of ten does not mean it is always right.

Two things we measured and dropped. **Telling members apart by voice:** with seven similar voices the speaker labels were unusable. **105B for names:** it named the right member in 48 to 69 of 115 cases against Prism's 97, and leaving its vote out made slightly more books right.

## Run it

Needs Node 20.12 or newer. There is nothing to install.

```sh
cp .env.example .env     # paste your key from https://indus.sarvam.ai
npm run dev              # http://localhost:3000
npm test
npm run eval -- 6 11,12,13    # noise level, meeting numbers. Uses credits
npm run voices           # checks every language with real voices. Uses credits
npm run sample           # makes the sample meeting again. Needs ffmpeg
```

Without a key the sample meeting still works. [Deploy it on Render](https://render.com/deploy?repo=https://github.com/jvikramsrd/lekka) and paste your key when asked, or use the `Dockerfile`. Phones only allow the microphone on `https`.

## Privacy

- The book stays in the browser. The server stores nothing.
- The meeting's sound passes through the server to Sarvam to be written down, and is never saved to disk. It stays in the page until you close it.
- A photo of the paper book passes through the server to Sarvam's Document AI, which says it keeps documents for 8 days. The server does not save it.
- The microphone is on during the meeting, and in a conversation only while it says it is your turn.
- Everyone in the room is recorded, so ask them first.

## Limits

- Two mistakes that cancel out leave the total right, and the cash cannot see them. Nor can it see a wrong name that both name checks agree on. That is why each member should hear her line.
- The book lives in one browser on one phone. If the phone is lost, so is the book, so download the spreadsheet after each meeting.
- Lekka hears the end of an answer by loudness. In a very loud room, press *I have finished* or tap.
- Hindi works in small checks. It and the nine newer languages have not been measured on whole meetings.
- The sample meeting's transcript was made before Saaras was given the names, so it shows the mistakes of that version.
- What Lekka says (`public/js/phrases.js`) still needs a native speaker's review in every language.
- [Koottam](https://devpost.com/software/koottam) also keeps a savings group's book by voice, with each entry dictated and confirmed. It is the safer choice when a secretary is happy to dictate.

## Licences

Code: MIT. Fonts: the Anek family and Tiro Devanagari, under the SIL Open Font License. Number words: [indic-numtowords](https://github.com/AI4Bharat/indic-numtowords) by AI4Bharat (MIT) and [indic-num2words](https://github.com/sutariyaraj/indic-num2words) (Apache 2.0).
