import { useLayoutEffect, useRef, useState } from 'react';

export function useDocumentScale(mode: 'split' | 'preview' | null, pageSize?: 'letter' | 'a4') {
  const viewportRef = useRef<HTMLDivElement>(null);
  const documentRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0, fit: 1 });
  const [manualZoom, setManualZoom] = useState<number | null>(null);

  useLayoutEffect(() => {
    setManualZoom(null);
    const viewport = viewportRef.current;
    const sheet = documentRef.current;
    if (!viewport || !sheet) return;

    const compute = () => {
      const style = getComputedStyle(viewport);
      const availableWidth =
        viewport.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const availableHeight =
        viewport.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      // Las dimensiones CSS conservan el tamaño anterior a la transformación.
      const width = Math.ceil(parseFloat(getComputedStyle(sheet).width));
      const height = Math.ceil(parseFloat(getComputedStyle(sheet).height));
      if (width && height && availableWidth > 0 && availableHeight > 0) {
        const fit = Math.min(availableWidth / width, availableHeight / height, 1);
        setSize({ width, height, fit });
      }
    };
    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(viewport);
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [mode, pageSize]);

  const zoom = manualZoom ?? size.fit;
  const zoomIn = () => setManualZoom(Math.min(1.4, zoom + 0.1));
  const zoomOut = () => setManualZoom(Math.max(Math.min(size.fit, 0.2), zoom - 0.1));
  const resetZoom = () => setManualZoom(null);

  return {
    viewportRef,
    documentRef,
    zoom,
    zoomIn,
    zoomOut,
    resetZoom,
    scaledSize: { width: Math.ceil(size.width * zoom), height: Math.ceil(size.height * zoom) },
  };
}
