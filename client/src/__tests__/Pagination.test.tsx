import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Pagination } from '@/components/ui';
import { getPaginationRange } from '@/hooks/usePagination';

function pageLabels(): string[] {
  // Ellipsis items are aria-hidden, so query the DOM directly rather than by role.
  const nav = screen.getByRole('navigation', { name: 'Pagination' });
  return Array.from(nav.querySelectorAll('.pagination__list > li')).map((li) => li.textContent ?? '');
}

describe('Pagination', () => {
  it('renders nothing when there is a single page or none', () => {
    const { container, rerender } = render(<Pagination page={1} totalPages={1} onChange={() => undefined} />);
    expect(container.innerHTML).toBe('');
    rerender(<Pagination page={1} totalPages={0} onChange={() => undefined} />);
    expect(container.innerHTML).toBe('');
  });

  it('renders every page when they fit', () => {
    render(<Pagination page={2} totalPages={5} onChange={() => undefined} />);
    expect(pageLabels()).toEqual(['1', '2', '3', '4', '5']);
  });

  it('collapses distant pages into ellipses around the current page', () => {
    render(<Pagination page={5} totalPages={10} onChange={() => undefined} />);
    expect(pageLabels()).toEqual(['1', '…', '4', '5', '6', '…', '10']);
  });

  it('marks the current page with aria-current', () => {
    render(<Pagination page={3} totalPages={8} onChange={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Page 3' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: 'Page 2' }).getAttribute('aria-current')).toBeNull();
  });

  it('calls onChange with the clicked page', () => {
    const onChange = vi.fn();
    render(<Pagination page={1} totalPages={4} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Page 3' }));
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it('does not fire onChange when clicking the current page', () => {
    const onChange = vi.fn();
    render(<Pagination page={2} totalPages={4} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('navigates with previous / next and disables them at the edges', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Pagination page={1} totalPages={3} onChange={onChange} />);
    const prev = screen.getByRole('button', { name: 'Previous page' }) as HTMLButtonElement;
    const next = screen.getByRole('button', { name: 'Next page' }) as HTMLButtonElement;
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    fireEvent.click(next);
    expect(onChange).toHaveBeenLastCalledWith(2);

    rerender(<Pagination page={3} totalPages={3} onChange={onChange} />);
    expect((screen.getByRole('button', { name: 'Next page' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it('clamps an out-of-range page', () => {
    const onChange = vi.fn();
    render(<Pagination page={99} totalPages={5} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Page 5' }).getAttribute('aria-current')).toBe('page');
    expect((screen.getByRole('button', { name: 'Next page' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('honours siblingCount', () => {
    render(<Pagination page={10} totalPages={20} siblingCount={2} onChange={() => undefined} />);
    expect(pageLabels()).toEqual(['1', '…', '8', '9', '10', '11', '12', '…', '20']);
  });

  it('accepts a custom aria-label and className', () => {
    render(<Pagination page={1} totalPages={3} onChange={() => undefined} ariaLabel="Results pages" className="x" />);
    const nav = screen.getByRole('navigation', { name: 'Results pages' });
    expect(nav.className).toContain('pagination');
    expect(nav.className).toContain('x');
  });
});

describe('getPaginationRange', () => {
  it('handles edges near the start and end', () => {
    expect(getPaginationRange(1, 10)).toEqual([1, 2, 3, 4, 5, 'ellipsis', 10]);
    expect(getPaginationRange(10, 10)).toEqual([1, 'ellipsis', 6, 7, 8, 9, 10]);
    expect(getPaginationRange(3, 10)).toEqual([1, 2, 3, 4, 5, 'ellipsis', 10]);
    expect(getPaginationRange(4, 10)).toEqual([1, 'ellipsis', 3, 4, 5, 'ellipsis', 10]);
  });

  it('keeps a constant length once pages overflow', () => {
    for (let page = 1; page <= 30; page += 1) {
      expect(getPaginationRange(page, 30)).toHaveLength(7);
    }
  });

  it('returns an empty list for zero pages', () => {
    expect(getPaginationRange(1, 0)).toEqual([]);
  });
});
