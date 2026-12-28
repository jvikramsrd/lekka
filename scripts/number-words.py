# Writes public/js/number-words.js: how 1 to 99 are said in each language.
# Words come from AI4Bharat's indic-numtowords (MIT), with spellings added from
# indic-num2words (Apache 2.0). Where one spelling stands for two numbers it is left out.
#   pip install indic-numtowords indic-num2words && python3 scripts/number-words.py
import json, pathlib, unicodedata
from indic_numtowords import num2words
from num_to_words import num_to_word

clean = lambda s: unicodedata.normalize('NFC', s).replace('\u200c', '').replace('\u200d', '').strip()
WRONG = {('kn', 83, 'ಎಂಬತ್ತೆರಡು'), ('bn', 11, 'একাদশ'), ('bn', 12, 'দ্বাদশ'), ('bn', 13, 'ত্রয়োদশ'), ('od', 10, 'ନଅ')}  # wrong in a source, or "eleventh" and not "eleven"
MORE = {('kn', 83): ['ಎಂಬತ್ತ್ಮೂರು', 'ಎಂಬತ್ತಮೂರು'], ('pa', 1): ['ਇਕ'], ('od', 60): ['ଷାଠିଏ', 'ଷାଠେ'], ('bn', 6): ['ছ'], ('bn', 9): ['ন'], ('gu', 60): ['સાઠ'], ('pa', 45): ['ਪੰਤਾਲੀ'], ('pa', 75): ['ਪਚੱਤਰ', 'ਪੰਝੱਤਰ']}
out = {}
for lang in ['ta', 'kn', 'ml', 'mr', 'bn', 'gu', 'pa', 'od']:
    src = 'or' if lang == 'od' else lang
    words = [[]]
    for n in range(1, 100):
        w = [clean(x) for x in num2words(n, lang=src, variations=True)] + [clean(num_to_word(n, lang=src))] + MORE.get((lang, n), [])
        words.append([x for x in dict.fromkeys(w) if x and (lang, n, x) not in {(a, b, clean(c)) for a, b, c in WRONG}])
    owner = {}
    for n, ws in enumerate(words):
        for w in ws: owner.setdefault(w.replace(' ', ''), set()).add(n)
    clash = {w: ns for w, ns in owner.items() if len(ns) > 1}
    if clash: print(lang, 'left out:', clash)
    out[lang] = ' '.join('/'.join(w.replace(' ', '_') for w in ws if w.replace(' ', '') not in clash) or '-' for ws in words[1:])
body = ',\n'.join(f"  {k}: '{v}'" for k, v in out.items())
pathlib.Path(__file__).parent.parent.joinpath('public/js/number-words.js').write_text(
    '// Made by scripts/number-words.py. 1 to 99 in order; "/" between spellings, "_" for a space.\n'
    '// Words from AI4Bharat indic-numtowords (MIT) and indic-num2words (Apache 2.0).\n'
    f'export const WORDS = {{\n{body},\n}};\n', encoding='utf-8')
