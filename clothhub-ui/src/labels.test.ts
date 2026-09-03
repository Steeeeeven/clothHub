import { describe, expect, it } from 'vitest'
import { categoryLabels, seasonLabels } from './labels'

describe('display labels', () => {
  it('uses Chinese labels for clothing categories and seasons', () => {
    expect(categoryLabels.TOP).toBe('上衣')
    expect(categoryLabels.SHOES).toBe('鞋子')
    expect(seasonLabels.SPRING).toBe('春')
    expect(seasonLabels.WINTER).toBe('冬')
  })
})
