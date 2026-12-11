import type { Label } from './sentiment'

export interface Snippet { text: string; label: Label; category: string }

// Invented example comments for the standalone demo. NOT student reviews.
export const DEMO_SNIPPETS: Snippet[] = [
  { text: 'The lectures are clear and the professor is really helpful.', label: 'positive', category: 'Teaching' },
  { text: 'Library is spacious, clean and a great place to study.', label: 'positive', category: 'Facilities' },
  { text: 'Canteen food is good and the staff are friendly.', label: 'positive', category: 'Food & Housing' },
  { text: 'The support office solved my problem quickly.', label: 'positive', category: 'Support' },
  { text: 'Campus clubs make it easy to meet friends.', label: 'positive', category: 'Campus Life' },
  { text: 'Modern labs and useful practical sessions.', label: 'positive', category: 'Facilities' },
  { text: 'I loved the workshop, it was excellent.', label: 'positive', category: 'Teaching' },
  { text: 'The hostel room is comfortable and welcoming.', label: 'positive', category: 'Food & Housing' },
  { text: 'Classes are okay, nothing special either way.', label: 'neutral', category: 'Teaching' },
  { text: 'The library timings are average for exam week.', label: 'neutral', category: 'Facilities' },
  { text: 'Food is fine, the menu changes every week.', label: 'neutral', category: 'Food & Housing' },
  { text: 'Admin replies take a day or two, as expected.', label: 'neutral', category: 'Support' },
  { text: 'Wi-Fi is slow and the classroom gets crowded.', label: 'negative', category: 'Facilities' },
  { text: 'The lecture was confusing and quite boring.', label: 'negative', category: 'Teaching' },
  { text: 'Hostel food was disappointing and expensive.', label: 'negative', category: 'Food & Housing' },
  { text: 'Support was unhelpful and my issue was delayed.', label: 'negative', category: 'Support' },
  { text: 'The event was noisy and badly organised.', label: 'negative', category: 'Campus Life' },
  { text: 'Broken chairs and dirty washrooms near the lab.', label: 'negative', category: 'Facilities' },
]

export const LABELS: Label[] = ['positive', 'neutral', 'negative']

export function demoOverview() {
  const counts = { positive: 0, neutral: 0, negative: 0 } as Record<Label, number>
  DEMO_SNIPPETS.forEach((s) => { counts[s.label] += 1 })
  const total = DEMO_SNIPPETS.length
  const percent = Object.fromEntries(
    LABELS.map((l) => [l, Math.round((1000 * counts[l]) / total) / 10]),
  ) as Record<Label, number>
  return { total, counts, percent }
}

export function demoCategories() {
  return [...new Set(DEMO_SNIPPETS.map((s) => s.category))].sort().map((category) => {
    const items = DEMO_SNIPPETS.filter((s) => s.category === category)
    const counts = { positive: 0, neutral: 0, negative: 0 } as Record<Label, number>
    items.forEach((s) => { counts[s.label] += 1 })
    return { category, total: items.length, counts, examples: items }
  })
}

export function demoKeywords(limit = 16) {
  const stop = new Set(['the', 'is', 'and', 'a', 'to', 'of', 'it', 'my', 'for', 'was', 'are', 'or', 'in', 'on'])
  const words = new Map<string, number>()
  DEMO_SNIPPETS.forEach((s) => {
    ;(s.text.toLowerCase().match(/[a-z']+/g) ?? [])
      .filter((w) => !stop.has(w) && w.length > 2)
      .forEach((w) => words.set(w, (words.get(w) ?? 0) + 1))
  })
  return [...words.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word, count]) => ({ word, count }))
}

// Original project figures — attribution/context only, never demo results.
export const ORIGINAL_PROJECT = {
  reviews: 6390,
  opinions: 26885,
  percent: { positive: 62.3, neutral: 7.8, negative: 29.9 } as Record<Label, number>,
  accuracyPercent: 76.2,
  macroF1: 0.643,
  dataset: 'EduRABSA',
  licence: 'CC BY-NC-SA 4.0',
}
