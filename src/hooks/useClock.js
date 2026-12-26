import { useSyncExternalStore } from "react";

// One shared timer serves every visible countdown component.
let currentTime = Date.now();
let intervalId = null;
const subscribers = new Set();

function publishTime() {
  currentTime = Date.now();
  subscribers.forEach((subscriber) => subscriber());
}

function stopClock() {
  if (intervalId !== null) {
    window.clearInterval(intervalId);
    intervalId = null;
  }
}

function syncClockWithVisibility() {
  if (typeof document === "undefined" || document.hidden) {
    stopClock();
    return;
  }

  if (intervalId === null && subscribers.size > 0) {
    currentTime = Date.now();
    intervalId = window.setInterval(publishTime, 1000);
    publishTime();
  }
}

function subscribeToClock(subscriber) {
  subscribers.add(subscriber);

  if (subscribers.size === 1) {
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", syncClockWithVisibility);
    }
    syncClockWithVisibility();
  }

  return () => {
    subscribers.delete(subscriber);

    if (subscribers.size === 0) {
      stopClock();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", syncClockWithVisibility);
      }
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
