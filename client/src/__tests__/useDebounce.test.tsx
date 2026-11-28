import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useDebounce } from '@/hooks/useDebounce';

describe('useDebounce', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the initial value immediately', () => {
    const { result } = renderHook(() => useDebounce('a', 300));
    expect(result.current).toBe('a');
  });

  it('updates only after the delay has elapsed', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 300), {
      initialProps: { value: 'a' },
    });
    rerender({ value: 'b' });
    expect(result.current).toBe('a');

    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(result.current).toBe('a');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('b');
  });

  it('restarts the timer on every change and emits only the last value', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 200), {
      initialProps: { value: 'h' },
    });
    for (const next of ['ho', 'hou', 'hous', 'house']) {
      rerender({ value: next });
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(result.current).toBe('h');
    }
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current).toBe('house');
  });

  it('uses 300ms by default', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounce(value), { initialProps: { value: 1 } });
    rerender({ value: 2 });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(result.current).toBe(1);
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(result.current).toBe(2);
  });

  it('applies changes synchronously when the delay is 0', () => {
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 0), { initialProps: { value: 'x' } });
    rerender({ value: 'y' });
    expect(result.current).toBe('y');
  });

  it('cancels the pending update on unmount', () => {
    const { rerender, unmount } = renderHook(({ value }) => useDebounce(value, 100), { initialProps: { value: 'a' } });
    rerender({ value: 'b' });
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');
    unmount();
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });

  it('keeps object identity until the debounced update fires', () => {
    const first = { page: 1 };
    const second = { page: 2 };
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 100), { initialProps: { value: first } });
    rerender({ value: second });
    expect(result.current).toBe(first);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(result.current).toBe(second);
  });
});
