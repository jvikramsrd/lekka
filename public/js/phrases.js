// What Lekka says aloud. Needs reading by a native speaker of each language.
const TE = {
  saving: 'మీ పొదుపు', repayment: 'మీరు కట్టిన వాయిదా', interest: 'మీరు కట్టిన వడ్డీ', fine: 'మీరు కట్టిన జరిమానా', loan: 'మీరు తీసుకున్న అప్పు', withdrawal: 'మీరు వెనక్కి తీసుకున్న పొదుపు',
};
const TE_SHORT = { saving: 'పొదుపు', repayment: 'వాయిదా', interest: 'వడ్డీ', fine: 'జరిమానా', loan: 'కొత్త అప్పు', withdrawal: 'తీసుకున్న పొదుపు' };
const HI = {
  saving: 'आपकी बचत', repayment: 'आपकी किस्त', interest: 'आपका ब्याज', fine: 'आपका जुर्माना', loan: 'आपका नया लोन', withdrawal: 'आपकी वापस ली हुई बचत',
};
const HI_SHORT = { saving: 'बचत', repayment: 'किस्त', interest: 'ब्याज', fine: 'जुर्माना', loan: 'नया लोन', withdrawal: 'वापस ली बचत' };

export const HEAD = { te: TE_SHORT, hi: HI_SHORT };
export const SAY = {
  te: {
    ask: (name, kind, amounts) => `${name}, ${TE[kind]} ${amounts.map((a) => `${a} రూపాయలా`).join(', ')}?`,
    paid: (name, kind) => `${name}, ఈ రోజు మీరు ${TE_SHORT[kind]} కట్టారా?`,
    again: (name) => `${name}, మీరు చెప్పింది సరిగ్గా వినపడలేదు. మీరు ఎంత కట్టారో ఫోన్ దగ్గరగా మళ్ళీ చెప్పండి.`,
    today: (name, parts) => `${name}. ఈ రోజు ${parts.map(([k, v]) => `${TE_SHORT[k]} ${v} రూపాయలు`).join(', ') || 'ఏమీ లేదు'}.`,
    saved: (v) => `మీ మొత్తం పొదుపు ${v} రూపాయలు.`,
    owes: (v) => (v ? `మీరు ఇంకా కట్టాల్సిన అప్పు ${v} రూపాయలు.` : 'మీకు అప్పు ఏమీ లేదు.'),
    cash: (v) => `పెట్టెలో ${v} రూపాయలు ఉన్నాయి.`,
    right: 'ఇది సరేనా?',
  },
  hi: {
    ask: (name, kind, amounts) => `${name}, ${HI[kind]} ${amounts.map((a) => `${a} रुपये`).join(' है या ')}?`,
    paid: (name, kind) => `${name}, क्या आज आपने ${HI_SHORT[kind]} जमा की?`,
    again: (name) => `${name}, आपकी बात ठीक से सुनाई नहीं दी। आपने कितना दिया, फ़ोन के पास आकर फिर से बताइए।`,
    today: (name, parts) => `${name}। आज ${parts.map(([k, v]) => `${HI_SHORT[k]} ${v} रुपये`).join(', ') || 'कुछ नहीं'}।`,
    saved: (v) => `आपकी कुल बचत ${v} रुपये है।`,
    owes: (v) => (v ? `आपका बाकी लोन ${v} रुपये है।` : 'आपका कोई लोन बाकी नहीं है।'),
    cash: (v) => `पेटी में ${v} रुपये हैं।`,
    right: 'क्या यह सही है?',
  },
};
