import { useRef, useState } from 'react';

/**
 * Arrastar uma alça sobre um desenho, com mouse, dedo ou caneta. `read(event)` diz o valor embaixo do ponteiro e
 * `onChange` só é chamado quando ele muda.
 */
export default function useDragValue({ read, onChange }) {
  const last = useRef(null);
  const [dragging, setDragging] = useState(false);
  const stop = () => { last.current = null; setDragging(false); };
  return [dragging, {
    onPointerDown: event => {
      if (event.button) return;
      event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      event.currentTarget.setPointerCapture?.(event.pointerId);
      last.current = { value: undefined };
      setDragging(true);
    },
    onPointerMove: event => {
      if (!last.current) return;
      const value = read(event);
      if (value === last.current.value) return;
      last.current.value = value;
      onChange(value);
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onLostPointerCapture: stop,
  }];
}
