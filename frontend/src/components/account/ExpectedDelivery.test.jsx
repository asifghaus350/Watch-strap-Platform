import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import ExpectedDelivery from './ExpectedDelivery'
import { deliveryWindow } from '../../utils/format'

describe('expected delivery', () => {
  it('shows the days the order should arrive, and nothing without them', () => {
    const { container, rerender } = render(<ExpectedDelivery estimate={{ from: '2026-11-18', by: '2026-11-19' }} />)
    expect(container).toHaveTextContent('Expected delivery: Wed, 18 Nov - Thu, 19 Nov')

    rerender(<ExpectedDelivery estimate={null} />)
    expect(screen.queryByText(/Expected delivery/)).not.toBeInTheDocument()
    expect(deliveryWindow({ from: '2026-11-18', by: '2026-11-18' })).toBe('Wed, 18 Nov')
  })
})
