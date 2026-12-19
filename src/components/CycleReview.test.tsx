import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CycleReview } from './CycleReview'

const review = (...times: number[]) => renderToStaticMarkup(
  <CycleReview
    cycles={times.map((seconds, i) => ({ id: String(i), seconds, at: '', good: i !== 2 }))}
    target={10}
    mean={times.reduce((sum, item) => sum + item, 0) / times.length}
  />,
)

describe('cycle review', () => {
  it('shows the largest overrun first, preserving its reject flag, and limits the first page', () => {
    const html = review(12, 11, 16, 11, 9)
    expect(html).toContain('4 of 5')
    expect(html).toContain('Cycles #3 and #1')
    expect(html).toContain('Reject</span>')
    expect(html).toContain('Rank 1–3 of 4')
    expect(html.match(/aria-pressed=/g)).toHaveLength(3)
    expect(html).toContain('aria-pressed="true"><span>Cycle #3</span>')
  })

  it('shows no ranking for a clean run and no pagination for a single overrun', () => {
    const clean = review(10, 9)
    expect(clean).toContain('No cycles exceeded')
    expect(clean).not.toContain('aria-pressed')
    const one = review(11)
    expect(one).toContain('Cycle #1 was the only overrun')
    expect(one).not.toContain('Previous')
  })
})
