import { describe, expect, test } from 'bun:test'
import { isHeadedFor } from '../src/components/match/page/below/aim'

// the picture and the graph, to the right of a list that ends at 300
const beside = { left: 300, right: 1400, top: 100, bottom: 600 }

describe('a pointer on its way to the picture and the graph', () => {
  test('is one that would get there going on straight', () => {
    expect(isHeadedFor({ x: 100, y: 150 }, { x: 120, y: 150 }, beside)).toBe(true)
    expect(isHeadedFor({ x: 100, y: 150 }, { x: 120, y: 170 }, beside)).toBe(true)
    expect(isHeadedFor({ x: 150, y: 550 }, { x: 170, y: 540 }, beside)).toBe(true)
  })

  test('is not one that goes down or up the list', () => {
    expect(isHeadedFor({ x: 100, y: 150 }, { x: 100, y: 180 }, beside)).toBe(false)
    expect(isHeadedFor({ x: 100, y: 300 }, { x: 102, y: 270 }, beside)).toBe(false)
  })

  test('is not one that goes away from them, or past them', () => {
    expect(isHeadedFor({ x: 200, y: 150 }, { x: 180, y: 150 }, beside)).toBe(false)
    expect(isHeadedFor({ x: 250, y: 560 }, { x: 258, y: 590 }, beside)).toBe(false)
  })

  test('is not one that hardly moved, or is there already', () => {
    expect(isHeadedFor({ x: 100, y: 150 }, { x: 103, y: 150 }, beside)).toBe(false)
    expect(isHeadedFor({ x: 290, y: 150 }, { x: 320, y: 150 }, beside)).toBe(false)
  })
})
