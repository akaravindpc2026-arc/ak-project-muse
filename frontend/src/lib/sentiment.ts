// Transparent lexicon sentiment scoring (mirrors backend/app/sentiment.py).
// This is a demo predictor, not the original project's trained model.

export type Label = 'positive' | 'neutral' | 'negative'

export interface Prediction {
  label: Label
  confidence: number
  probabilities: Record<Label, number>
  score: number
  matchedWords: { word: string; polarity: Label; contribution: number; negated: boolean }[]
  category: string
  method: string
  disclaimer: string
}

const POSITIVE: Record<string, number> = {
  amazing: 2.4, awesome: 2.4, best: 2.2, brilliant: 2.4, clean: 1.2, clear: 1.2,
  comfortable: 1.4, enjoy: 1.8, excellent: 2.6, fantastic: 2.5, friendly: 1.8,
  good: 1.6, great: 2.2, helpful: 1.9, improved: 1.5, love: 2.4, loved: 2.4,
  modern: 1.1, nice: 1.4, organised: 1.3, organized: 1.3, perfect: 2.6,
  quick: 1.1, recommend: 1.7, spacious: 1.2, supportive: 1.9, useful: 1.5,
  welcoming: 1.7, wonderful: 2.5,
}
const NEGATIVE: Record<string, number> = {
  awful: 2.5, bad: 1.8, boring: 1.6, broken: 2.0, confusing: 1.7, crowded: 1.3,
  delayed: 1.5, dirty: 1.9, difficult: 1.4, disappointed: 2.1, expensive: 1.4,
  frustrating: 2.1, horrible: 2.6, late: 1.2, noisy: 1.4, poor: 1.9, problem: 1.5,
  problems: 1.5, rude: 2.0, slow: 1.4, terrible: 2.6, unhelpful: 2.0,
  uncomfortable: 1.7, worst: 2.6,
}
const NEGATORS = new Set(['not', 'no', 'never', "isn't", "wasn't", "don't", "doesn't", "can't", 'cannot'])
const INTENSIFIERS: Record<string, number> = { very: 1.4, really: 1.3, extremely: 1.6, so: 1.2, quite: 1.15 }

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  Teaching: ['teacher', 'teaching', 'lecture', 'lecturer', 'class', 'professor', 'course'],
  Facilities: ['library', 'lab', 'classroom', 'building', 'wifi', 'facility', 'facilities', 'room'],
  'Food & Housing': ['food', 'canteen', 'hostel', 'dorm', 'cafeteria', 'meal', 'housing'],
  Support: ['support', 'staff', 'admin', 'office', 'helpdesk', 'advisor', 'service'],
  'Campus Life': ['campus', 'club', 'event', 'friends', 'sports', 'community', 'festival'],
}

export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z']+/g) ?? []
}

function detectCategory(tokens: string[]): string {
  let best = 'General'
  let bestHits = 0
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const hits = tokens.filter((t) => keywords.includes(t)).length
    if (hits > bestHits) { best = category; bestHits = hits }
  }
  return best
}

export function predictSentiment(text: string): Prediction {
  const tokens = tokenize(text)
  let score = 0
  const matchedWords: Prediction['matchedWords'] = []
  tokens.forEach((token, i) => {
    let weight = 0
    let polarity: Label | null = null
    if (token in POSITIVE) { weight = POSITIVE[token]; polarity = 'positive' }
    else if (token in NEGATIVE) { weight = -NEGATIVE[token]; polarity = 'negative' }
    if (!polarity) return
    let multiplier = 1
    if (i > 0 && tokens[i - 1] in INTENSIFIERS) multiplier *= INTENSIFIERS[tokens[i - 1]]
    const negated = tokens.slice(Math.max(0, i - 3), i).some((t) => NEGATORS.has(t))
    if (negated) multiplier *= -0.9
    const contribution = weight * multiplier
    score += contribution
    matchedWords.push({ word: token, polarity, contribution: Math.round(contribution * 100) / 100, negated })
  })

  const logits: Record<Label, number> = {
    positive: score,
    neutral: 0.35 - Math.abs(score) * 0.35,
    negative: -score,
  }
  const exps = (Object.keys(logits) as Label[]).map((k) => [k, Math.exp(logits[k])] as const)
  const total = exps.reduce((sum, [, v]) => sum + v, 0)
  const probabilities = Object.fromEntries(
    exps.map(([k, v]) => [k, Math.round((v / total) * 10000) / 10000]),
  ) as Record<Label, number>
  const label = (Object.keys(probabilities) as Label[]).reduce((a, b) =>
    probabilities[a] >= probabilities[b] ? a : b)

  return {
    label,
    confidence: probabilities[label],
    probabilities,
    score: Math.round(score * 1000) / 1000,
    matchedWords,
    category: detectCategory(tokens),
    method: 'transparent lexicon (demo, in your browser)',
    disclaimer: 'Demo lexicon prediction, not the original trained model. Mixed or sarcastic reviews can be misread.',
  }
}
