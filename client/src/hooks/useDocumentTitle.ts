import { useEffect } from 'react';

export const APP_NAME = import.meta.env?.VITE_APP_NAME || 'EstateHub';

/** Sets document.title to "<title> · EstateHub" and restores the previous title on unmount. */
export function useDocumentTitle(title?: string | null): void {
  useEffect(() => {
    const previous = document.title;
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
