import { useEffect, useRef } from "react";

const handlers = new Map();
let nextHandlerId = 0;

export function useNativeBack(handler, priority = 0) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const id = ++nextHandlerId;
    handlers.set(id, {
      priority,
      run: () => handlerRef.current?.() === true,
    });

    return () => handlers.delete(id);
  }, [priority]);
}

export function requestNativeBackChild() {
  const orderedHandlers = [...handlers.values()].sort(
    (a, b) => b.priority - a.priority
  );

  for (const handler of orderedHandlers) {
    if (handler.run()) return true;
  }

  return false;
}
