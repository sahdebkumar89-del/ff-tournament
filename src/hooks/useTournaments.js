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

async function loadTournaments() {
  if (inFlightRequest) return inFlightRequest;

  publish({ loading: true, error: null });

  inFlightRequest = (async () => {
    try {
      const tournaments = await getTournaments();
      publish({
        tournaments,
        loading: false,
        error: null,
      });
    } catch (error) {
      publish({
        loading: false,
        error,
      });
    } finally {
      inFlightRequest = null;
    }
  })();

  return inFlightRequest;
}

function subscribe(subscriber) {
  subscribers.add(subscriber);

  if (subscribers.size === 1) {
    loadTournaments();
    refreshTimer = window.setInterval(loadTournaments, 60 * 1000);
    window.addEventListener("tournament:joined", loadTournaments);
  }

  return () => {
    subscribers.delete(subscriber);

    if (subscribers.size === 0) {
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
