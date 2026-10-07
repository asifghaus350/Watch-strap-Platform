import { describe, expect, it } from 'vitest'

import { normalizeBaseUrl } from './client'

describe('normalizeBaseUrl', () => {
  it.each([
    ['HTTP://LOCALHOST:5000/API', 'http://localhost:5000/API'],
    ['http://localhost:5000/api/', 'http://localhost:5000/api'],
    ['  https://API.example.com/api  ', 'https://api.example.com/api'],
    ['', 'http://localhost:5000/api'],
    [undefined, 'http://localhost:5000/api'],
    ['/api', '/api'],
  ])('%j → %j', (value, expected) => {
    expect(normalizeBaseUrl(value)).toBe(expected)
  })
})
