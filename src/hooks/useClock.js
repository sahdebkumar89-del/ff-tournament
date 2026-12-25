import { useSyncExternalStore } from "react";

// One shared timer serves every visible countdown component.
let currentTime = Date.now();
let intervalId = null;
const subscribers = new Set();

function publishTime() {
  currentTime = Date.now();
  subscribers.forEach((subscriber) => subscriber());
}

function subscribeToClock(subscriber) {
  subscribers.add(subscriber);

  if (subscribers.size === 1 && typeof window !== "undefined") {
    currentTime = Date.now();
    intervalId = window.setInterval(publishTime, 1000);
  }

  return () => {
    subscribers.delete(subscriber);

    if (subscribers.size === 0 && intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
  };
}

function getClockSnapshot() {
  return currentTime;
}

export function useClock() {
  return useSyncExternalStore(
    subscribeToClock,
    getClockSnapshot,
    getClockSnapshot
  );
}
