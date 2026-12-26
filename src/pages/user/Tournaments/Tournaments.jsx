import React, { useEffect, useMemo, useState } from "react";
import { refreshTournaments, useTournaments } from "../../../hooks/useTournaments.js";
import TournamentDetails from "./TournamentDetails.jsx";
import { useClock } from "../../../hooks/useClock.js";
import { useNativeBack } from "../../../hooks/useNativeBack.js";
import "./tournamentShowcase.css";

const FILTERS = ["ALL", "SOLO", "DUO", "SQUAD"];
const DHAKA_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Dhaka",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export default function Tournaments({ userId }) {
  const [selectedTournament, setSelectedTournament] = useState(null);
  const { tournaments, loading, error } = useTournaments(userId, !selectedTournament);
  const [filter, setFilter] = useState("ALL");
  const [retryCount, setRetryCount] = useState(0);
  const [now, setNow] = useState(Date.now());

  useNativeBack(() => {
    if (!selectedTournament) return false;
    setSelectedTournament(null);
    return true;
  }, 50);

  useEffect(() => {
    refreshTournaments(userId);
  }, [userId, retryCount]);

  useEffect(() => {
    if (selectedTournament) return undefined;

    const nextBoundary = getNextTournamentBoundary(tournaments, now);
    if (!Number.isFinite(nextBoundary)) return undefined;

    const timer = window.setTimeout(() => {
      setNow(Date.now());
    }, Math.max(0, nextBoundary - Date.now() + 25));

    return () => window.clearTimeout(timer);
  }, [tournaments, now, selectedTournament]);

  const dateSortedTournaments = useMemo(() => {
    const byMode = filter === "ALL"
      ? tournaments
      : tournaments.filter((tournament) => tournament.mode === filter);

    return [...byMode].sort((a, b) => {
      const dateCompare = String(a.tournament_date).localeCompare(String(b.tournament_date));
      if (dateCompare !== 0) return dateCompare;

      return Number(a.slot_id) - Number(b.slot_id);
    });
  }, [tournaments, filter]);

  const filtered = useMemo(() => {
    const active = [];
    const finished = [];

    for (const tournament of dateSortedTournaments) {
      (isFinishedForDisplay(tournament, now) ? finished : active).push(tournament);
    }

    return active.concat(finished);
  }, [dateSortedTournaments, now]);

  const today = DHAKA_DATE_FORMATTER.format(new Date(now));

  const testingTournaments = filtered
    .filter((tournament) => isTestingTournament(tournament))
    .sort((a, b) => Number(a.slot_id) - Number(b.slot_id));

  const realFiltered = filtered.filter((tournament) => !isTestingTournament(tournament));

  const upcoming = realFiltered.filter((tournament) =>
    tournament.tournament_date === today &&
    !isFinishedForDisplay(tournament, now)
  );

  const lowerSection = realFiltered.filter((tournament) =>
    !(
      tournament.tournament_date === today &&
      !isFinishedForDisplay(tournament, now)
    )
  );

  if (selectedTournament) {
    return (
      <TournamentDetails
        tournament={selectedTournament}
        onBack={() => setSelectedTournament(null)}
      />
    );
  }

  const renderCard = (tournament) => (
    <TournamentCard
      key={tournament.id}
      tournament={tournament}
      onSelect={setSelectedTournament}
      now={now}
    />
  );

  return (
    <main className="tournaments-page ff-tournament-discovery" style={styles.page}>
      <div style={styles.header}>
        <div>
          <div style={styles.kicker}>FREE FIRE • BATTLE ROYALE</div>
          <h1 style={styles.title}>Tournaments</h1>
        </div>
        <span className="ff-showcase-brand">FREE F<span>!</span>RE</span>
      </div>

      <div className="ff-tournament-filters" style={styles.filters}>
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            className={`tournament-filter ${filter === item ? "is-active" : ""}`}
            onClick={() => setFilter(item)}
            style={{ ...styles.filterButton, ...(filter === item ? styles.filterActive : null) }}
          >
            {item}
          </button>
        ))}
      </div>

      {loading && <div style={styles.statusCard}>Loading tournaments...</div>}
      {error && (
        <div style={styles.errorCard} role="alert">
          <p style={{ margin: "0 0 10px" }}>Unable to load tournaments right now. {error?.message || "Please try again."}</p>
          <button type="button" onClick={() => setRetryCount((count) => count + 1)} style={styles.retryButton}>Try again</button>
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div style={styles.emptyCard}>
          <div style={styles.emptyIcon}>◈</div>
          <h2 style={styles.emptyTitle}>No upcoming tournaments</h2>
          <p style={styles.emptyText}>New daily Battle Royale slots are generated automatically.</p>
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <>
          {testingTournaments.length > 0 && (
            <>
              <h2 className="ff-tournament-section-title ff-testing-title" style={styles.sectionTitle}>Testing Tournaments</h2>
              <div className="ff-testing-grid" style={styles.testingGrid}>
                {testingTournaments.map((tournament) => (
                  <TestingTournamentCard
                    key={tournament.id}
                    tournament={tournament}
                    onSelect={setSelectedTournament}
                    now={now}
                  />
                ))}
              </div>
            </>
          )}

          {upcoming.length > 0 && (
            <>
              <h2 className="ff-tournament-section-title" style={styles.sectionTitle}>Upcoming Tournaments</h2>
              <div className="ff-tournament-list" style={styles.list}>{upcoming.map(renderCard)}</div>
            </>
          )}

          {lowerSection.length > 0 && (
            <>
              <h2 className="ff-tournament-section-title ff-completed-title" style={{ ...styles.sectionTitle, marginTop: "26px" }}>
                Completed & Next Registration
              </h2>
              <div className="ff-tournament-list" style={styles.list}>{lowerSection.map(renderCard)}</div>
            </>
          )}
        </>
      )}
    </main>
  );
}

const TournamentCard = React.memo(function TournamentCard({ tournament, onSelect, now }) {
  const finished = isFinishedForDisplay(tournament, now);

  return (
    <article className="tournament-card ff-tournament-card" style={styles.card}>
      <div style={styles.cardTop}>
        <div>
          <span style={styles.modeBadge}>{tournament.mode}</span>
          <h2 style={styles.time}>{formatTime(tournament.scheduled_start_time)}</h2>
          <span style={styles.date}>{tournament.tournament_date}</span>
        </div>
        <div style={styles.headerStatus}>
          <span style={statusStyle(tournament.status)}>
            {displayStatus(tournament, now)}
          </span>
          <span style={styles.capacityMini}>
            {tournament.playerCount ?? 0}/{tournament.max_players} Players
          </span>
          <span style={styles.neededMini}>
            {Math.max(0, Number(tournament.max_players) - Number(tournament.playerCount ?? 0))} needed
          </span>
          {tournament.mode !== "SOLO" && (
            <span style={styles.teamMini}>
              {tournament.teamCount ?? 0}/{tournament.max_teams} Teams
            </span>
          )}
        </div>
      </div>

      <div className="ff-tournament-card-stats" style={styles.stats}>
        <Stat label="ENTRY" value={`৳${Number(tournament.entry_fee).toFixed(0)}`} />
        <Stat label="1ST PRIZE" value={`৳${Number(tournament.first_prize).toFixed(0)}`} />
        <Stat label="KILL" value={`৳${Number(tournament.kill_reward).toFixed(0)}`} />
      </div>

      <TournamentCountdown tournament={tournament} />

      <button
        type="button"
        onClick={() => onSelect(tournament)}
        style={styles.joinButton}
      >
        {tournament.status === "REGISTRATION" && !finished
          ? "View & Join"
          : "View Tournament"}
      </button>
    </article>
  );
});

const TournamentCountdown = React.memo(function TournamentCountdown({ tournament }) {
  const now = useClock();
  const nextOpen = nextRegistrationOpenTimestamp(tournament);
  const finished = isFinishedForDisplay(tournament, now);
  const showNextRegistration =
    finished &&
    Number.isFinite(nextOpen) &&
    now < nextOpen &&
    tournament.nextRegistrationTournament?.tournament_date;

  return (
    <div style={styles.countdownRow}>
      {showNextRegistration ? (
        <div style={styles.reRegistrationInfo}>
          <span style={styles.nextRegistrationDate}>
            Next Registration : {formatDateDDMMYYYY(tournament.nextRegistrationTournament.tournament_date)}
          </span>
          <span style={styles.openAgain}>
            Open Again in {formatCountdown(nextOpen - now)}
          </span>
        </div>
      ) : (
        <span style={styles.countdown}>{registrationLabel(tournament, now)}</span>
      )}
    </div>
  );
});

const TestingTournamentCard = React.memo(function TestingTournamentCard({ tournament, onSelect, now }) {
  const finished = isFinishedForDisplay(tournament, now);
  const playerCount = Number(tournament.playerCount ?? 0);
  const teamCount = Number(tournament.teamCount ?? 0);
  const isTeamMode = tournament.mode !== "SOLO";
  const currentCount = isTeamMode ? teamCount : playerCount;
  const maxCount = isTeamMode
    ? Number(tournament.max_teams ?? 0)
    : Number(tournament.max_players ?? 0);
  const isFull = maxCount > 0 && currentCount >= maxCount;

  return (
    <article className="ff-testing-card" style={{ ...styles.testingCard, ...(finished ? styles.testingFinishedCard : {}) }}>
      <span style={styles.testingBadge}>TEST</span>
      <span style={styles.testingMode}>{tournament.mode}</span>
      <strong style={styles.testingTime}>{formatTime(tournament.scheduled_start_time)}</strong>
      <span style={styles.testingDate}>{formatDateDDMMYYYY(tournament.tournament_date)}</span>
      <span style={styles.testingFree}>FREE ENTRY</span>
      <span style={styles.testingNoPrize}>NO PRIZE</span>
      <span style={styles.testingStatus}>{displayStatus(tournament, now)}</span>

      <div style={styles.testingCapacity}>
        <strong>{currentCount} / {maxCount}</strong>
        <span>{isTeamMode ? "Teams" : "Players"}</span>
      </div>

      <button
        type="button"
        onClick={() => onSelect(tournament)}
        disabled={isFull || finished || tournament.status !== "REGISTRATION"}
        style={{
          ...styles.testingJoinButton,
          ...(isFull ? styles.testingFullButton : null),
          ...(finished || tournament.status !== "REGISTRATION" ? styles.testingDisabledButton : null),
        }}
      >
        {isFull ? "FULL" : tournament.status === "REGISTRATION" && !finished ? "JOIN FREE" : "VIEW"}
      </button>
    </article>
  );
});
function getNextTournamentBoundary(tournaments, now) {
  let nextBoundary = Number.POSITIVE_INFINITY;

  for (const tournament of tournaments || []) {
    const end = tournamentEndTimestamp(tournament);
    if (Number.isFinite(end) && end > now) {
      nextBoundary = Math.min(nextBoundary, end);
    }

    const nextOpen = nextRegistrationOpenTimestamp(tournament);
    if (Number.isFinite(nextOpen) && nextOpen > now) {
      nextBoundary = Math.min(nextBoundary, nextOpen);
    }
  }

  const dhakaToday = DHAKA_DATE_FORMATTER.format(new Date(now));
  const nextDhakaMidnight =
    new Date(`${dhakaToday}T00:00:00+06:00`).getTime() + 24 * 60 * 60 * 1000;

  if (nextDhakaMidnight > now) {
    nextBoundary = Math.min(nextBoundary, nextDhakaMidnight);
  }

  return nextBoundary;
}

function isTestingTournament(tournament) {
  const slotId = Number(tournament?.slot_id);
  return slotId >= 31 && slotId <= 33;
}

const Stat = React.memo(function Stat({ label, value }) {
  return <div className="ff-tournament-stat" style={styles.stat}><span>{label}</span><strong>{value}</strong></div>;
});

function tournamentStartTimestamp(tournament) {
  if (!tournament?.tournament_date || !tournament?.scheduled_start_time) return Number.POSITIVE_INFINITY;
  return new Date(`${tournament.tournament_date}T${String(tournament.scheduled_start_time).slice(0, 8)}+06:00`).getTime();
}

function formatTime(value) {
  if (!value) return "—";
  const [hourText, minuteText] = String(value).slice(0, 5).split(":");
  let hour = Number(hourText);
  const minute = minuteText || "00";
  const suffix = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  return `${hour}:${minute} ${suffix}`;
}

function isFinishedForDisplay(tournament, now) {
  if (!tournament) return false;
  if (tournament.status === "COMPLETED" || tournament.status === "CANCELLED") {
    return true;
  }

  const end = tournamentEndTimestamp(tournament);
  return Number.isFinite(end) && now >= end;
}

function displayStatus(tournament, now) {
  if (tournament.status === "CANCELLED") return "CANCELLED";
  if (isFinishedForDisplay(tournament, now)) return "COMPLETED";
  if (tournament.status === "STARTED") return "LIVE";
  if (tournament.status === "REGISTRATION") return "OPEN";
  return tournament.status;
}

function tournamentEndTimestamp(tournament) {
  if (!tournament?.tournament_date || !tournament?.scheduled_end_time) {
    return Number.POSITIVE_INFINITY;
  }

  const start = tournamentStartTimestamp(tournament);
  const end = new Date(
    `${tournament.tournament_date}T${String(tournament.scheduled_end_time).slice(0, 8)}+06:00`
  ).getTime();

  // The final 11:30 PM slot can end after midnight. In that case the
  // end time belongs to the following day, not earlier on the same day.
  if (Number.isFinite(start) && Number.isFinite(end) && end <= start) {
    return end + 24 * 60 * 60 * 1000;
  }

  return end;
}

function nextRegistrationOpenTimestamp(tournament) {
  // A completed slot may show a countdown only when the actual next-day
  // tournament exists and is enabled. If Admin turned that next-day slot
  // OFF, there is no next registration cycle to advertise.
  const nextTournament = tournament?.nextRegistrationTournament;

  if (!nextTournament?.is_enabled) {
    return Number.POSITIVE_INFINITY;
  }

  if (!nextTournament.registration_opens_at) {
    return Number.POSITIVE_INFINITY;
  }

  const nextOpen = new Date(
    nextTournament.registration_opens_at
  ).getTime();

  return Number.isFinite(nextOpen)
    ? nextOpen
    : Number.POSITIVE_INFINITY;
}

function registrationLabel(tournament, now) {
  if (tournament.status === "CANCELLED") return "CANCELLED";

  if (isFinishedForDisplay(tournament, now)) {
    const nextOpen = nextRegistrationOpenTimestamp(tournament);

    if (Number.isFinite(nextOpen) && now < nextOpen) {
      const nextDate = tournament.nextRegistrationTournament?.tournament_date;
      return nextDate
        ? `Registration opens again in ${formatCountdown(nextOpen - now)} • Next Registration: ${nextDate}`
        : `Registration opens again in ${formatCountdown(nextOpen - now)}`;
    }

    // Do not claim that this completed slot is reopening. The next
    // registration belongs to the separate next-day tournament instance.
    if (!Number.isFinite(nextOpen)) {
      return "COMPLETED";
    }

    return "Registration Open";
  }

  if (tournament.status !== "REGISTRATION") {
    return tournament.status.replace("_", " ");
  }

  const registrationOpen = tournament.registration_opens_at
    ? new Date(tournament.registration_opens_at).getTime()
    : Number.NEGATIVE_INFINITY;

  if (now < registrationOpen) return "Registration not open yet";

  const start = tournamentStartTimestamp(tournament);
  const remaining = start - 30 * 60 * 1000 - now;

  if (remaining <= 0) return "Registration closed";
  if (remaining > 30 * 60 * 1000) return "Registration open";

  return `Closes in ${formatCountdown(remaining)}`;
}

function formatDateDDMMYYYY(value) {
  if (!value) return "";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return day && month && year ? `${day}-${month}-${year}` : value;
}

function formatCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  }

  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

function statusStyle(status) {
  if (status === "REGISTRATION") return { ...styles.status, background: "#162b20", color: "#7fe4a0" };
  if (status === "STARTED") return { ...styles.status, background: "#382316", color: "#ffb267" };
  return { ...styles.status, background: "#24252a", color: "#aaa9af" };
}

const styles = {
  page: { maxWidth: "760px", margin: "0 auto", padding: "22px 18px 40px" },
  header: { display: "flex", alignItems: "end", justifyContent: "space-between", gap: "12px", marginBottom: "18px" },
  kicker: { fontSize: "9px", letterSpacing: "1.8px", fontWeight: "900", color: "#ff7130" },
  title: { margin: "5px 0 0", fontSize: "27px", letterSpacing: "-.5px" },
  brBadge: { padding: "7px 9px", borderRadius: "8px", background: "#241719", color: "#ff8964", fontSize: "9px", fontWeight: "900" },
  filters: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "7px", padding: "5px", borderRadius: "13px", background: "#121216", border: "1px solid #29272b", marginBottom: "16px" },
  filterButton: { border: "none", borderRadius: "9px", background: "transparent", color: "#85828a", padding: "9px 4px", fontSize: "10px", fontWeight: "900" },
  filterActive: { background: "#351b18", color: "#ff9b5a" },
  sectionTitle: { margin: "0 0 11px", fontSize: "14px", fontWeight: "900", color: "#eee" },
  list: { display: "grid", gap: "12px" },
  testingGrid: { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "8px", marginBottom: "20px" },
  testingCard: { padding: "11px 8px", borderRadius: "14px", background: "#151316", border: "1px solid #6b4a1d", display: "flex", flexDirection: "column", alignItems: "center", gap: "5px", textAlign: "center", boxShadow: "0 7px 18px rgba(0,0,0,.16)" },
  testingFinishedCard: { opacity: ".72" },
  testingBadge: { padding: "4px 6px", borderRadius: "6px", background: "#ff8a3d", color: "#111", fontSize: "7px", fontWeight: "900", letterSpacing: ".6px" },
  testingMode: { fontSize: "15px", fontWeight: "950", letterSpacing: ".5px" },
  testingTime: { fontSize: "12px", color: "#ffad68" },
  testingDate: { color: "#77757c", fontSize: "8px" },
  testingFree: { color: "#7fe4a0", fontSize: "7px", fontWeight: "900" },
  testingNoPrize: { color: "#ff8c8c", fontSize: "7px", fontWeight: "900" },
  testingStatus: { color: "#c8c4ca", fontSize: "7px", fontWeight: "900" },
  testingCapacity: { width: "100%", marginTop: "1px", padding: "4px 3px", borderRadius: "7px", background: "#1d1a1d", border: "1px solid #302a2e", display: "flex", flexDirection: "column", alignItems: "center", gap: "1px", fontSize: "7px" },
  testingJoinButton: { width: "100%", marginTop: "2px", padding: "8px 4px", border: "none", borderRadius: "8px", background: "linear-gradient(135deg, #ff9a3d 0%, #ff7130 48%, #d83d31 100%)", color: "#fff", fontSize: "8px", fontWeight: "900" },
  testingFullButton: { background: "#3a2426", color: "#ff9b9b" },
  testingDisabledButton: { opacity: ".55", cursor: "not-allowed" },
  card: { padding: "16px", borderRadius: "19px", background: "#121216", border: "1px solid #29272b", boxShadow: "0 8px 24px rgba(0,0,0,.18)" },
  cardTop: { display: "flex", justifyContent: "space-between", alignItems: "start", gap: "10px" },
  modeBadge: { display: "inline-block", padding: "5px 7px", borderRadius: "7px", background: "#311919", color: "#ff795f", fontSize: "9px", fontWeight: "900" },
  time: { margin: "9px 0 1px", fontSize: "23px", fontWeight: "900" },
  date: { color: "#77757c", fontSize: "10px" },
  status: { padding: "5px 8px", borderRadius: "8px", fontSize: "8px", fontWeight: "900", whiteSpace: "nowrap" },
  headerStatus: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "3px", minWidth: "90px" },
  capacityMini: { color: "#d5d2d8", fontSize: "9px", fontWeight: "800", whiteSpace: "nowrap" },
  neededMini: { color: "#77757c", fontSize: "8px", whiteSpace: "nowrap" },
  teamMini: { color: "#77757c", fontSize: "8px", whiteSpace: "nowrap" },
  stats: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", marginTop: "15px" },
  stat: { padding: "10px", borderRadius: "11px", background: "#19181c", border: "1px solid #27262a", display: "grid", gap: "4px" },
  countdownRow: { display: "flex", justifyContent: "flex-end", marginTop: "8px" },
  countdown: { color: "#ffad68", fontWeight: "800", textAlign: "right" },
  reRegistrationInfo: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "3px", width: "100%", fontSize: "10px", lineHeight: 1.25 },
  nextRegistrationDate: { color: "#d5d2d8", fontWeight: "800", textAlign: "right" },
  openAgain: { color: "#ffad68", fontWeight: "800", textAlign: "right" },
  joinButton: { width: "100%", marginTop: "13px", padding: "12px", border: "none", borderRadius: "11px", background: "linear-gradient(135deg, #ff9a3d 0%, #ff7130 48%, #d83d31 100%)", color: "#fff", fontWeight: "900", boxShadow: "0 8px 22px rgba(235,72,42,.20)" },
  statusCard: { padding: "16px", borderRadius: "15px", background: "#121216", border: "1px solid #29272b", color: "#8f8c93", fontSize: "12px" },
  retryButton: { border: "1px solid #82402f", borderRadius: "9px", padding: "9px 14px", background: "#3a201b", color: "#ffb17b", fontSize: "10px", fontWeight: "900", cursor: "pointer" },
  errorCard: { padding: "16px", borderRadius: "15px", background: "#2b1518", border: "1px solid #713038", color: "#ffaaa8", fontSize: "12px" },
  emptyCard: { padding: "35px 20px", borderRadius: "19px", background: "#121216", border: "1px solid #29272b", textAlign: "center" },
  emptyIcon: { color: "#ff7130", fontSize: "31px", marginBottom: "9px" },
  emptyTitle: { margin: "0 0 7px", fontSize: "19px" },
  emptyText: { margin: 0, color: "#87848b", fontSize: "12px", lineHeight: 1.5 },
};