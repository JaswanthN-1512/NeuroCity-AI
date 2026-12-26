import { it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Brand, fmtTime, HUD } from '../src/ui/Hud'
import { Panels } from '../src/ui/Panels'
import { interpolate } from '../src/engine/fleet'
import { set, useGame } from '../src/store'
import { sample } from '../src/city/streets'
import Result from '../src/ui/Result'

afterEach(cleanup)
it('shows the active game identity and clock', () => {
  render(<Brand />)
  expect(screen.getByText('AI')).toBeTruthy()
  expect(fmtTime(1065)).toBe('17:45')
  expect(fmtTime(180)).toBe('03:00')
})
it('interpolates across the yaw wrap', () => {
  let v = interpolate({ x: 2, z: 0, yaw: -3.13 }, { x: 0, z: 0, yaw: 3.13 }, 0.5)
  expect(v.x).toBe(1)
  expect(v.yaw).toBeCloseTo(Math.PI)
})
it('samples the same road in the forward direction', () => {
  expect(
    sample(
      [
        [0, 70],
        [0, 0],
      ],
      56,
    ).slice(0, 2),
  ).toEqual([0, 14])
})
it('opens the settings panel and saves preferences', () => {
  set({ panel: 'Menu', state: { mode: 'Emergency', weather: 'Clear', density: 60, people: 15 } })
  render(
    <MemoryRouter>
      <Panels />
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByText('Settings'))
  fireEvent.click(screen.getByText('Reduce flashing'))
  expect(JSON.parse(localStorage.getItem('neuro-prefs')).reduced).toBe(true)
})
it('shows the timeout at the exact deadline', () => {
  set({
    panel: '',
    state: {
      mode: 'Emergency',
      mission: 1,
      status: 'failed',
      elapsed: 179.9999999,
      metrics: { congestion: 50 },
    },
  })
  render(<Result />)
  expect(screen.getByText('Time expired')).toBeTruthy()
  expect(screen.getByText('03:00')).toBeTruthy()
})
it('renders the mission HUD and opens its route card', () => {
  set({
    panel: '',
    city: null,
    online: true,
    state: {
      mode: 'Emergency',
      mission: 1,
      weather: 'Light rain',
      minute: 1065,
      status: 'ready',
      elapsed: 0,
      limit: 180,
      speed: 1,
      cars: [],
      routes: [[]],
      remaining: 183,
      metrics: { congestion: 30 },
    },
  })
  render(<HUD />)
  expect(screen.getByText('17:45')).toBeTruthy()
  expect(screen.getByLabelText('City map')).toBeTruthy()
  fireEvent.click(screen.getByText('Clear the hospital route'))
  expect(useGame.getState().panel).toBe('Dispatch')
})
