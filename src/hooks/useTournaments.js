import { useSyncExternalStore } from "react";
import { getTournaments } from "../services/tournaments/tournamentService.js";

let snapshot = {
  tournaments: [],
  loading: true,
  error: null,
};

let inFlightRequest = null;
let refreshTimer = null;
const subscribers = new Set();

function publish(nextState) {
  snapshot = { ...snapshot, ...nextState };
  subscribers.forEach((subscriber) => subscriber());
}

function loadTournaments() {
  if (inFlightRequest) return inFlightRequest;

  publish({ loading: true, error: null });

  const request = Promise.resolve()
    .then(() => getTournaments())
    .then((tournaments) => {
      publish({
        tournaments,
        loading: false,
        error: null,
      });
    })
    .catch((error) => {
      publish({
        loading: false,
        error,
      });
    })
    .finally(() => {
      inFlightRequest = null;
    });

  inFlightRequest = request;
  return request;
}

function subscribe(subscriber) {
  subscribers.add(subscriber);

  if (subscribers.size === 1) {
    loadTournaments();

    if (typeof window !== "undefined") {
      refreshTimer = window.setInterval(loadTournaments, 60 * 1000);
      window.addEventListener("tournament:joined", loadTournaments);
    }
  }

  return () => {
    subscribers.delete(subscriber);

    if (subscribers.size === 0 && typeof window !== "undefined") {
      if (refreshTimer !== null) {
        window.clearInterval(refreshTimer);
        refreshTimer = null;
      }

      window.removeEventListener("tournament:joined", loadTournaments);
    }
  };
}

function getSnapshot() {
  return snapshot;
}

export function useTournaments() {
  return useSyncExternalStore(
    subscribe,
    getSnapshot,
    getSnapshot
  );
}
