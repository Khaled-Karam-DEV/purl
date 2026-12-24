import { describe, expect, it } from 'vitest'
import { between, clash, hours, lanes, monday, past, plus, starts } from './rules'
import type { Shift } from './types'
const s = (id: string, from: number, to: number, who: string | null = 'a', day = '2027-06-12'): Shift => ({ id, day, from: from * 60, to: to * 60, who })
describe('weeks', () => {
  it('start on Monday, Sunday included', () => { expect(monday(new Date(2027, 5, 13, 23))).toBe('2027-06-07'); expect(monday(new Date(2027, 5, 7))).toBe('2027-06-07'); expect(monday(new Date(2027, 0, 1))).toBe('2026-12-28') })
  it('survive the clocks changing', () => { expect(plus('2027-03-27', 1)).toBe('2027-03-28'); expect(plus('2027-03-28', 1)).toBe('2027-03-29'); expect(between('2027-03-22', '2027-03-29')).toBe(7); expect(between('2027-10-25', '2027-11-01')).toBe(7) })
})
describe('two places at once', () => {
  it('is a clash', () => { expect(clash([s('1', 8, 14)], s('2', 13, 19, null), 'a')?.id).toBe('1') })
  it('back to back is fine', () => { expect(clash([s('1', 8, 14)], s('2', 14, 19, null), 'a')).toBeUndefined() })
  it('other people, other days and the shift itself are fine', () => { expect(clash([s('1', 8, 14, 'b'), s('2', 8, 14, 'a', '2027-06-13'), s('3', 8, 14)], s('3', 9, 12), 'a')).toBeUndefined() })
})
describe('the cloth', () => {
  it('uses as few columns as it can', () => { const l = lanes([s('1', 7, 13), s('2', 8, 14), s('3', 13, 19), s('4', 14, 20)]); expect(l.count).toBe(2); expect([...l.at.values()]).toEqual([0, 1, 0, 1]) })
  it('keeps everyone in place when a shift changes hands', () => { const d = [s('1', 7, 13), s('2', 7, 13, 'b')], a = lanes(d), b = lanes([d[0]!, { ...d[1]!, who: null }]); expect([...a.at]).toEqual([...b.at]) })
  it('has room for a busy day', () => { expect(lanes([1, 2, 3, 4, 5].map((n) => s(`${n}`, 8, 12, `${n}`))).count).toBe(5); expect(lanes([]).count).toBe(0) })
})
it('hours add up', () => { expect(hours([s('1', 8, 14), s('2', 14, 15.5), s('3', 8, 20, 'b')], 'a')).toBe(7.5) })
describe('the café’s own clock', () => {
  it('decides, wherever the phone is', () => {
    const x = s('1', 8, 14); expect(starts(x, 'Europe/London')).toBe(Date.UTC(2027, 5, 12, 7)); expect(starts(x, 'Africa/Cairo')).toBe(Date.UTC(2027, 5, 12, 5)); expect(starts(x, 'America/New_York')).toBe(Date.UTC(2027, 5, 12, 12))
    expect(past(x, Date.UTC(2027, 5, 12, 6, 59), 'Europe/London')).toBe(false); expect(past(x, Date.UTC(2027, 5, 12, 7), 'Europe/London')).toBe(true)
  })
  it('is right on the days the clocks change', () => { expect(starts(s('1', 8, 14, 'a', '2027-03-28'), 'Europe/London')).toBe(Date.UTC(2027, 2, 28, 7)); expect(starts(s('1', 8, 14, 'a', '2027-10-31'), 'Europe/London')).toBe(Date.UTC(2027, 9, 31, 8)) })
})
it('a shift that has begun is past', () => { const x = s('1', 8, 14); expect(past(x, new Date(2027, 5, 12, 7, 59).getTime())).toBe(false); expect(past(x, new Date(2027, 5, 12, 8).getTime())).toBe(true) })
