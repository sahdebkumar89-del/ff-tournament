import React, { useEffect, useMemo, useRef, useState } from "react";
import AdminWallet from "../Wallet/AdminWallet.jsx";
import AdminResults from "../Results/AdminResults.jsx";
import AdminNotifications from "../Notifications/AdminNotifications.jsx";
import AdminHelpInbox from "../HelpInbox/AdminHelpInbox.jsx";
import { supabase } from "../../../lib/supabase/client.js";
import ConfirmDialog from "../../../components/common/ConfirmDialog.jsx";
import { requestNativeBackChild } from "../../../hooks/useNativeBack.js";

const DHAKA_DATE_PARTS_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Dhaka",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function dhakaDate(offsetDays = 0) {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  const parts = DHAKA_DATE_PARTS_FORMATTER.formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export default function AdminTournaments({ onBack }) {
  const [tournaments, setTournaments] = useState([]);
  const hasLoadedRef = useRef(false);
  const loadingRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState("");
  const [confirmAction, setConfirmAction] = useState(null);

  const [roomTournamentId, setRoomTournamentId] =
    useState(null);

  const [roomLoading, setRoomLoading] =
    useState(false);

  const [roomSaving, setRoomSaving] =
    useState(false);

  const [roomReleasing, setRoomReleasing] =
    useState(false);

  const [room, setRoom] = useState(null);
  const [roomId, setRoomId] = useState("");
  const [roomPassword, setRoomPassword] =
    useState("");

  const [showWallet, setShowWallet] =
    useState(false);

  const [showResults, setShowResults] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showHelpInbox, setShowHelpInbox] = useState(false);
  const [dayView, setDayView] = useState("today");
  const [editTarget, setEditTarget] = useState(null);
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [createForm, setCreateForm] = useState({
    mode: "SOLO",
    tournamentDate: "",
    startTime: "09:00",
  });
  const todayDate = dhakaDate(0);
  const tomorrowDate = dhakaDate(1);
  const currentMinute = Math.floor(Date.now() / 60000);
  const roomTournament = roomTournamentId === null
    ? null
    : tournaments.find((tournament) => tournament.id === roomTournamentId) || null;

  const tournamentCounts = useMemo(() => {
    let today = 0;
    let tomorrow = 0;
    let testing = 0;
    let live = 0;
    let rollover = 0;

    for (const tournament of tournaments) {
      const isTesting = isTestingTournament(tournament);

      if (isTesting) {
        testing += 1;
      } else {
        if (tournament.tournament_date === todayDate) today += 1;
        if (tournament.tournament_date === tomorrowDate) tomorrow += 1;
        if (tournament.status === "STARTED") live += 1;
      }

      if (isRolloverEligible(tournament)) rollover += 1;
    }

    return { today, tomorrow, testing, live, rollover };
  }, [tournaments, todayDate, tomorrowDate, currentMinute]);


  async function loadTournaments() {
    if (loadingRef.current) return;
    loadingRef.current = true;
    if (!hasLoadedRef.current) setLoading(true);
    setMessage("");

    try {
      const today = dhakaDate(0);
      const horizon = dhakaDate(7);

      const [realResult, testingResult] = await Promise.all([
        supabase
          .from("tournaments")
          .select("*")
          .gte("tournament_date", today)
          .lte("tournament_date", horizon)
          .not("slot_id", "gte", 31)
          .order("tournament_date", { ascending: true })
          .order("scheduled_start_time", { ascending: true }),
        supabase
          .from("tournaments")
          .select("*")
          .gte("slot_id", 31)
          .lte("slot_id", 33)
          .order("tournament_date", { ascending: true })
          .order("scheduled_start_time", { ascending: true }),
      ]);

      const { data: realData, error: realError } = realResult;
      const { data: testingData, error: testingError } = testingResult;
      const error = realError || testingError;

      if (error) {
        setMessage(error.message);
        return;
      }

      const rows = [...(realData || []), ...(testingData || [])];

      if (rows.length > 0) {
        const { data: counts, error: countError } = await supabase.rpc(
          "get_tournament_capacity_counts",
          { p_tournament_ids: rows.map((tournament) => tournament.id) }
        );

        if (countError) {
          setMessage(countError.message);
          return;
        }

        const countMap = new Map(
          (counts || []).map((row) => [
            Number(row.tournament_id),
            {
              playerCount: Number(row.player_count || 0),
              teamCount: Number(row.team_count || 0),
            },
          ])
        );

        rows.forEach((tournament) => {
          const count = countMap.get(Number(tournament.id));
          tournament.playerCount = count?.playerCount ?? 0;
          tournament.teamCount = count?.teamCount ?? 0;
        });
      }

      rows.sort((a, b) => {
        const aDone = a.status === "COMPLETED" || a.status === "CANCELLED";
        const bDone = b.status === "COMPLETED" || b.status === "CANCELLED";

        if (aDone !== bDone) return Number(aDone) - Number(bDone);

        return `${a.tournament_date}T${a.scheduled_start_time}`.localeCompare(
          `${b.tournament_date}T${b.scheduled_start_time}`
        );
      });
      setTournaments(rows);
    } catch (error) {
      setMessage(error?.message || "Unable to load tournaments.");
    } finally {
      loadingRef.current = false;
      setLoading(false);
      hasLoadedRef.current = true;
    }
  }

  useEffect(() => {
    loadTournaments();

    const timer = window.setInterval(() => {
      loadTournaments();
    }, 60 * 1000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    function handleAdminBack() {
      if (requestNativeBackChild()) return;
      if (showWallet) return setShowWallet(false);
      if (showResults) return setShowResults(false);
      if (showHelpInbox) return setShowHelpInbox(false);
      if (showNotifications) return setShowNotifications(false);
      if (confirmAction) return setConfirmAction(null);
      if (roomTournamentId !== null) {
        setRoomTournamentId(null);
        setRoom(null);
        setMessage("");
        return;
      }
      if (showCreate) return setShowCreate(false);
      if (editTarget) return setEditTarget(null);
      if (cancelTarget) {
        setCancelTarget(null);
        setCancelReason("");
        return;
      }
      onBack?.();
    }

    window.addEventListener("ff-native-back", handleAdminBack);
    return () => window.removeEventListener("ff-native-back", handleAdminBack);
  }, [
    showWallet,
    showResults,
    showHelpInbox,
    showNotifications,
    roomTournamentId,
    showCreate,
    editTarget,
    cancelTarget,
    confirmAction,
    onBack,
  ]);

  async function saveSchedule() {
    if (!editTarget || !editDate || !editTime) return;
    setBusyId(editTarget.id);
    setMessage("");
    const { error } = await supabase.rpc("admin_update_tournament_schedule", {
      p_tournament_id: editTarget.id,
      p_tournament_date: editDate,
      p_scheduled_start_time: editTime,
    });
    if (error) setMessage(error.message);
    else { setMessage("Tomorrow schedule updated."); setEditTarget(null); await loadTournaments(); }
    setBusyId(null);
  }

  async function createTournament() {
    if (!createForm.tournamentDate || !createForm.startTime) {
      setMessage("Tournament date and start time are required.");
      return;
    }

    setBusyId("create");
    setMessage("");

    const { error } = await supabase.rpc("admin_create_tournament", {
      p_mode: createForm.mode,
      p_tournament_date: createForm.tournamentDate,
      p_scheduled_start_time: createForm.startTime,
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Tournament created with the approved mode preset.");
      setShowCreate(false);
      await loadTournaments();
    }

    setBusyId(null);
  }

  async function toggleTournament(tournament) {
    const nextEnabled = tournament.is_enabled === false;
    setBusyId(tournament.id);
    setMessage("");

    const { error } = await supabase.rpc("admin_set_tournament_enabled", {
      p_tournament_id: tournament.id,
      p_enabled: nextEnabled,
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage(nextEnabled ? "Tournament enabled." : "Tournament disabled.");
      await loadTournaments();
    }

    setBusyId(null);
  }

  function openCancelDialog(tournament) {
    setCancelTarget(tournament);
    setCancelReason("");
    setMessage("");
  }

  async function cancelTournament() {
    if (!cancelTarget || !cancelReason.trim()) return;

    const tournament = cancelTarget;
    setBusyId(tournament.id);
    setMessage("");

    const { error } = await supabase.rpc("admin_cancel_tournament", {
      p_tournament_id: tournament.id,
      p_reason: cancelReason.trim(),
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Tournament cancelled and eligible refunds processed.");
      setCancelTarget(null);
      setCancelReason("");
      await loadTournaments();
    }

    setBusyId(null);
  }

  async function startTournament(tournament) {
    setBusyId(tournament.id);
    setMessage("");

    const { error } = await supabase.rpc(
      "admin_start_tournament",
      {
        p_tournament_id: tournament.id,
      }
    );

    if (error) {
      setMessage(error.message);
    } else {
      setMessage(
        "Tournament started successfully."
      );

      await loadTournaments();
    }

    setBusyId(null);
  }

  async function openRoomManager(tournamentId) {
    setRoomTournamentId(tournamentId);
    setRoomLoading(true);
    setRoom(null);
    setRoomId("");
    setRoomPassword("");
    setMessage("");

    const { data, error } = await supabase.rpc(
      "admin_get_tournament_room",
      {
        p_tournament_id: tournamentId,
      }
    );

    if (error) {
      setMessage(error.message);
    } else {
      const row = Array.isArray(data)
        ? data[0]
        : data;

      setRoom(row || null);
      setRoomId(row?.room_id || "");
      setRoomPassword(
        row?.room_password || ""
      );
    }

    setRoomLoading(false);
  }

  async function saveRoom() {
    if (!roomTournamentId) return;

    if (!roomId.trim() || !roomPassword.trim()) {
      setMessage(
        "Room ID and password are required."
      );
      return;
    }

    setRoomSaving(true);
    setMessage("");

    const { error } = await supabase.rpc(
      "admin_upsert_tournament_room",
      {
        p_tournament_id: roomTournamentId,
        p_room_id: roomId.trim(),
        p_room_password: roomPassword.trim(),
      }
    );

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Room credentials saved.");

      await openRoomManager(
        roomTournamentId
      );
    }

    setRoomSaving(false);
  }

  async function releaseRoom() {
    if (!roomTournamentId) return;

    setRoomReleasing(true);
    setMessage("");

    const { error } = await supabase.rpc(
      "admin_release_tournament_room",
      {
        p_tournament_id: roomTournamentId,
      }
    );

    if (error) {
      setMessage(error.message);
    } else {
      setMessage(
        "Room credentials released to joined players."
      );

      await openRoomManager(
        roomTournamentId
      );
    }

    setRoomReleasing(false);
  }

  function formatTime12Hour(value) {
  if (!value) return "";
  const parts = String(value).split(":");
  const hour = Number(parts[0]);
  const minute = parts[1] ?? "00";
  if (!Number.isFinite(hour)) return value;
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minute} ${suffix}`;
}

function scheduledStart(tournament) {
    if (
      !tournament?.tournament_date ||
      !tournament?.scheduled_start_time
    ) {
      return Number.POSITIVE_INFINITY;
    }

    return new Date(
      `${tournament.tournament_date}T${tournament.scheduled_start_time.slice(
        0,
        8
      )}+06:00`
    ).getTime();
  }

  function canManualStart(tournament) {
    // Start control is only for today's matches. Tomorrow/rollover matches
    // must not show a Start button.
    if (tournament.tournament_date !== dhakaDate(0)) {
      return false;
    }

    if (
      !["REGISTRATION", "FULL"].includes(
        tournament.status
      )
    ) {
      return false;
    }

    const joinedPlayers =
      tournament.mode === "SOLO"
        ? Number(tournament.playerCount ?? 0)
        : Number(tournament.teamCount ?? 0) *
          (tournament.mode === "DUO" ? 2 : 4);

    const capacityPlayers =
      tournament.mode === "SOLO"
        ? Number(tournament.max_players ?? 0)
        : Number(tournament.max_teams ?? 0) *
          (tournament.mode === "DUO" ? 2 : 4);

    // Testing follows the same manual-start rule as Real tournaments.
    // The only difference is its separate Testing view and zero-value rewards.
    return joinedPlayers > 0;
  }

  if (showWallet) {
    return (
      <AdminWallet
        onBack={() => setShowWallet(false)}
      />
    );
  }

  if (showResults) {
    return (
      <AdminResults
        onBack={() => setShowResults(false)}
      />
    );
  }

  if (showHelpInbox) {
    return (
      <AdminHelpInbox onBack={() => setShowHelpInbox(false)} />
    );
  }

  if (showNotifications) {
    return (
      <AdminNotifications
        onBack={() => setShowNotifications(false)}
      />
    );
  }

  return (
    <div className={`ff-admin${showCreate ? " is-create-screen" : roomTournamentId !== null ? " is-room-screen" : ""}`} style={styles.page}>
      <div className="ff-admin-header" style={styles.header}>
        <div>
          <div style={styles.kicker}>ADMIN PANEL</div>
          <h1 style={styles.title}>{showCreate ? "Create Tournament" : roomTournamentId !== null ? "Room Credentials" : "Control Center"}</h1>
          <div style={styles.subtitle}>{showCreate ? "Create a match using the approved tournament presets." : roomTournamentId !== null ? (roomTournament ? `${roomTournament.mode} • ${roomTournament.tournament_date} • ${(roomTournament.scheduled_start_time || "").slice(0, 5)}` : "Set and release room access for this tournament.") : "সবকিছু কয়েক ক্লিকেই manage করুন"}</div>
        </div>
        <button type="button" onClick={() => {
          if (showCreate) {
            setShowCreate(false);
          } else if (roomTournamentId !== null) {
            setRoomTournamentId(null);
            setRoom(null);
            setMessage("");
          } else {
            onBack?.();
          }
        }} style={styles.backButton}>
          {showCreate || roomTournamentId !== null ? "Back" : "User App"}
        </button>
      </div>

      <div className="ff-admin-nav" style={styles.adminNav}>
        <button type="button" onClick={() => setShowCreate((value) => !value)} style={styles.navPrimary}>
          {showCreate ? "Close" : "+ Create"}
        </button>
        <button type="button" onClick={() => setShowResults(true)} style={styles.navButton}>Results</button>
        <button type="button" onClick={() => setShowWallet(true)} style={styles.navButton}>Wallet</button>
        <button type="button" onClick={() => setShowNotifications(true)} style={styles.navButton}>Notify</button>
        <button type="button" onClick={() => setShowHelpInbox(true)} style={styles.navButton}>Help</button>
      </div>

      <div className="ff-admin-summary-grid" style={styles.summaryGrid}>
        <div style={styles.summaryCard}><span style={styles.summaryCardLabel}>Today</span><strong style={styles.summaryCardValue}>{tournamentCounts.today}</strong></div>
        <div style={styles.summaryCard}><span style={styles.summaryCardLabel}>Tomorrow</span><strong style={styles.summaryCardValue}>{tournamentCounts.tomorrow}</strong></div>
        <div style={styles.summaryCard}><span style={styles.summaryCardLabel}>Testing</span><strong style={styles.summaryCardValue}>{tournamentCounts.testing}</strong></div>
        <div style={styles.summaryCard}><span style={styles.summaryCardLabel}>Live</span><strong style={styles.summaryCardValue}>{tournamentCounts.live}</strong></div>
      </div>

      {message && (
        <div className="ff-admin-feedback" style={styles.message} role="status" aria-live="polite">
          {message}
        </div>
      )}

      <div className="ff-admin-day-switcher" style={styles.daySwitcher}>
        <button
          type="button"
          onClick={() => setDayView("today")}
          style={dayView === "today" ? styles.dayButtonActive : styles.dayButton}
        >
          Today&apos;s Matches
          <span style={styles.dayCount}>{tournamentCounts.today}</span>
        </button>
        <button
          type="button"
          onClick={() => setDayView("tomorrow")}
          style={dayView === "tomorrow" ? styles.dayButtonActive : styles.dayButton}
        >
          Tomorrow&apos;s Matches
          <span style={styles.dayCount}>{tournamentCounts.tomorrow}</span>
        </button>
        <button
          type="button"
          onClick={() => setDayView("testing")}
          style={dayView === "testing" ? styles.dayButtonActive : styles.dayButton}
        >
          Testing
          <span style={styles.dayCount}>{tournamentCounts.testing}</span>
        </button>
        <button
          type="button"
          onClick={() => setDayView("pending")}
          style={dayView === "pending" ? styles.dayButtonActive : styles.dayButton}
        >
          Rollover / Pending
          <span style={styles.dayCount}>{tournamentCounts.rollover}</span>
        </button>
      </div>

      <div className="ff-admin-day-heading" style={styles.dayHeading}>
        <strong>
          {dayView === "today"
            ? "Today’s Real Matches"
            : dayView === "tomorrow"
              ? "Tomorrow’s Real Matches"
              : dayView === "testing"
                ? "Testing Tournaments"
                : "Rollover / Pending Matches"}
        </strong>
        <span>
          {dayView === "today"
            ? dhakaDate(0)
            : dayView === "tomorrow"
              ? dhakaDate(1)
              : dayView === "testing"
                ? "Separate testing pool"
                : "Eligible near-full/full matches · same tournament records"}
          {dayView === "pending" ? " · Admin rollover shortlist" : dayView === "testing" ? " · Not part of Today/Tomorrow" : " · 30-slot main schedule"}
        </span>
      </div>

      {showCreate && (
        <section className="ff-admin-create-panel" style={styles.createPanel}>
          <div style={styles.roomKicker}>CREATE TOURNAMENT</div>
          <h2 style={styles.createTitle}>New BR Tournament</h2>

          <label style={styles.label}>
            Mode
            <select
              value={createForm.mode}
              onChange={(event) =>
                setCreateForm((value) => ({
                  ...value,
                  mode: event.target.value,
                }))
              }
              style={styles.input}
            >
              <option value="SOLO">SOLO</option>
              <option value="DUO">DUO</option>
              <option value="SQUAD">SQUAD</option>
            </select>
          </label>

          <label style={styles.label}>
            Tournament date
            <input
              type="date"
              value={createForm.tournamentDate}
              onChange={(event) =>
                setCreateForm((value) => ({
                  ...value,
                  tournamentDate: event.target.value,
                }))
              }
              style={styles.input}
            />
          </label>

          <label style={styles.label}>
            Start time
            <input
              type="time"
              step="1800"
              value={createForm.startTime}
              onChange={(event) =>
                setCreateForm((value) => ({
                  ...value,
                  startTime: event.target.value,
                }))
              }
              style={styles.input}
            />
          </label>

          <div style={styles.createNote}>
            Approved entry fees, prizes, kill reward and capacity are used automatically from the selected mode preset.
          </div>

          <button
            type="button"
            disabled={busyId === "create"}
            onClick={createTournament}
            style={styles.startButton}
          >
            {busyId === "create" ? "Creating..." : "Create Tournament"}
          </button>
        </section>
      )}

      {loading ? (
        <div style={styles.empty}>
          Loading tournaments...
        </div>
      ) : tournaments.length === 0 ? (
        <div style={styles.empty}>
          No tournaments available.
        </div>
      ) : (
        <div className="ff-admin-tournament-list" style={styles.list}>
          {tournaments.filter((tournament) =>
            dayView === "today"
              ? !isTestingTournament(tournament) && tournament.tournament_date === dhakaDate(0)
              : dayView === "tomorrow"
                ? !isTestingTournament(tournament) && tournament.tournament_date === dhakaDate(1)
                : dayView === "testing"
                  ? isTestingTournament(tournament)
                  : isRolloverEligible(tournament)
          ).map((tournament) => (
            <article
              key={tournament.id}
              className={`ff-admin-tournament-card${roomTournamentId === tournament.id ? " is-room-active" : ""}`}
              style={styles.card}
            >
              <div style={styles.cardTop}>
                <div>
                  <span style={styles.mode}>
                    {tournament.mode}
                  </span>

                  <h2 style={styles.cardTitle}>
                    Tournament #{tournament.id}
                  </h2>
                </div>

                <span
                  style={statusStyle(
                    tournament.status
                  )}
                >
                  {tournament.status}
                </span>
              </div>

              <div style={styles.meta}>
                <span>
                  {tournament.tournament_date}
                </span>

                <span>
                  {formatTime12Hour(
                    tournament.scheduled_start_time
                  )}
                </span>

                {dayView !== "today" && dayView !== "testing" && (
                  <span
                    style={
                      isRegistrationOpen(tournament)
                        ? styles.registrationOpen
                        : styles.registrationClosed
                    }
                  >
                    {isRegistrationOpen(tournament)
                      ? "Registration OPEN"
                      : "Not Open · " + formatRegistrationOpenAt(tournament.registration_opens_at)}
                  </span>
                )}

                <span style={styles.capacityMeta}>
                  Enrolled{" "}
                  {tournament.mode === "SOLO"
                    ? tournament.playerCount
                    : tournament.teamCount}{" "}
                  /{" "}
                  {tournament.mode === "SOLO"
                    ? tournament.max_players
                    : tournament.max_teams}
                  {tournament.mode !== "SOLO" ? " teams" : " players"}
                </span>
              </div>

              {(
                (dayView === "today" &&
                  ["REGISTRATION", "FULL", "STARTED"].includes(tournament.status)) ||
                (dayView === "tomorrow" &&
                  ["REGISTRATION", "FULL"].includes(tournament.status))
              ) && (
                <div style={styles.adminCardActions}>
                  {["REGISTRATION", "FULL"].includes(tournament.status) && (
                    <button
                      type="button"
                      disabled={busyId === tournament.id}
                      onClick={() => toggleTournament(tournament)}
                      style={styles.roomButton}
                    >
                      {tournament.is_enabled === false ? "Turn ON" : "Turn OFF"}
                    </button>
                  )}

                  {dayView === "today" || dayView === "testing" ? (
                    <button
                      type="button"
                      onClick={() => openRoomManager(tournament.id)}
                      style={styles.roomButton}
                    >
                      Room
                    </button>
                  ) : dayView === "tomorrow" ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditTarget(tournament);
                        setEditDate(dhakaDate(1));
                        setEditTime(tournament.scheduled_start_time?.slice(0, 5) || "");
                      }}
                      style={styles.roomButton}
                    >
                      Edit Time
                    </button>
                  ) : null}
                </div>
              )}

              {canManualStart(tournament) && (
                <button
                  type="button"
                  disabled={
                    busyId === tournament.id ||
                    Date.now() < scheduledStart(tournament)
                  }
                  onClick={() => setConfirmAction({ type: "start", tournament })}
                  style={styles.startButton}
                >
                  {busyId === tournament.id
                    ? "Starting..."
                    : Date.now() < scheduledStart(tournament)
                      ? "Start Tournament (waiting for time)"
                      : "Start Tournament"}
                </button>
              )}

              {["REGISTRATION", "FULL"].includes(tournament.status) && (
                <button
                  type="button"
                  disabled={busyId === tournament.id}
                  onClick={() => openCancelDialog(tournament)}
                  style={styles.cancelButton}
                >
                  Cancel Tournament
                </button>
              )}

              {roomTournamentId ===
                tournament.id && (
                <section
                  className="ff-admin-room-panel"
                  style={styles.roomPanel}
                >
                  <div
                    style={
                      styles.roomPanelHeader
                    }
                  >
                    <div>
                      <div
                        style={
                          styles.roomKicker
                        }
                      >
                        ROOM DELIVERY
                      </div>

                      <h3
                        style={
                          styles.roomTitle
                        }
                      >
                        Room Credentials
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setRoomTournamentId(
                          null
                        );
                        setRoom(null);
                      }}
                      style={styles.closeButton}
                    >
                      Close
                    </button>
                  </div>

                  {roomLoading ? (
                    <div
                      style={
                        styles.roomLoading
                      }
                    >
                      Loading room...
                    </div>
                  ) : (
                    <>
                      <label
                        style={styles.label}
                      >
                        Room ID

                        <input
                          value={roomId}
                          onChange={(event) =>
                            setRoomId(
                              event.target.value
                            )
                          }
                          placeholder="Enter Room ID"
                          style={styles.input}
                        />
                      </label>

                      <label
                        style={styles.label}
                      >
                        Password

                        <input
                          value={roomPassword}
                          onChange={(event) =>
                            setRoomPassword(
                              event.target.value
                            )
                          }
                          placeholder="Enter Room Password"
                          style={styles.input}
                        />
                      </label>

                      <div
                        style={
                          styles.roomActions
                        }
                      >
                        <button
                          type="button"
                          disabled={roomSaving}
                          onClick={saveRoom}
                          style={
                            styles.saveButton
                          }
                        >
                          {roomSaving
                            ? "Saving..."
                            : "Save Room"}
                        </button>

                        <button
                          type="button"
                          disabled={
                            !room ||
                            roomReleasing
                          }
                          onClick={() => setConfirmAction({ type: "release" })}
                          style={
                            styles.releaseButton
                          }
                        >
                          {roomReleasing
                            ? "Releasing..."
                            : "Release Now"}
                        </button>
                      </div>

                      <div
                        style={
                          styles.releaseInfo
                        }
                      >
                        {room?.released_at
                          ? `Released at ${formatReleasedAt(
                              room.released_at
                            )}`
                          : "Automatic release: 10 minutes before match when the tournament is full/started."}
                      </div>
                    </>
                  )}
                </section>
              )}
            </article>
          ))}
        </div>
      )}
      {editTarget && (
        <div style={styles.modalBackdrop}>
          <section style={styles.modal}>
            <div style={styles.modalKicker}>TOMORROW SCHEDULE</div>
            <h2 style={styles.modalTitle}>Change Schedule</h2>
            <div style={styles.scheduleDateNote}>
              Tomorrow · {dhakaDate(1)}
            </div>
            <label style={styles.label}>Start time<input type="time" step="1800" value={editTime} onChange={(e) => setEditTime(e.target.value)} style={styles.input} /></label>
            <div style={styles.modalActions}>
              <button type="button" onClick={() => setEditTarget(null)} style={styles.modalKeep}>Keep</button>
              <button type="button" disabled={busyId === editTarget.id} onClick={saveSchedule} style={styles.modalCancel}>{busyId === editTarget.id ? "Saving..." : "Save"}</button>
            </div>
          </section>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.type === "release" ? "Release room credentials?" : "Start this tournament now?"}
        description={confirmAction?.type === "release"
          ? "The saved room ID and password will become available to joined players."
          : "Starting the tournament changes its status and begins the match workflow."}
        confirmLabel={confirmAction?.type === "release" ? "Release Room" : "Start Tournament"}
        danger={confirmAction?.type === "release"}
        busy={confirmAction?.type === "release" ? roomReleasing : Boolean(confirmAction?.tournament && busyId === confirmAction.tournament.id)}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          const action = confirmAction;
          setConfirmAction(null);
          if (action?.type === "release") releaseRoom();
          else if (action?.tournament) startTournament(action.tournament);
        }}
      />

      {cancelTarget && (
        <div style={styles.modalBackdrop}>
          <section style={styles.modal}>
            <div style={styles.modalKicker}>CANCEL TOURNAMENT</div>
            <h2 style={styles.modalTitle}>Tournament #{cancelTarget.id} বাতিল করবেন?</h2>
            <p style={styles.modalText}>
              Cancel করলে valid participants-এর entry fee automatically refund হবে এবং users-কে reason সহ notification যাবে।
            </p>
            <label style={styles.label}>
              Cancellation reason <span style={styles.required}>Required</span>
              <textarea
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                placeholder="কেন tournament cancel করছেন?"
                style={styles.textarea}
                autoFocus
              />
            </label>
            <div style={styles.modalActions}>
              <button type="button" onClick={() => setCancelTarget(null)} style={styles.modalKeep}>
                No, Keep
              </button>
              <button
                type="button"
                disabled={!cancelReason.trim() || busyId === cancelTarget.id}
                onClick={cancelTournament}
                style={styles.modalCancel}
              >
                {busyId === cancelTarget.id ? "Cancelling..." : "Confirm Cancel"}
              </button>
            </div>
          </section>
        </div>
      )}

    </div>
  );
}

function isTestingTournament(tournament) {
  return [31, 32, 33].includes(Number(tournament?.slot_id));
}

function isRolloverEligible(tournament) {
  if (!tournament || isTestingTournament(tournament)) return false;

  const today = dhakaDate(0);

  if (tournament.tournament_date !== today) {
    return false;
  }

  if (!["REGISTRATION", "FULL"].includes(tournament.status)) {
    return false;
  }

  if (!tournament.scheduled_start_time) {
    return false;
  }

  const scheduledTime = new Date(
    tournament.tournament_date + "T" +
      tournament.scheduled_start_time.slice(0, 8) +
      "+06:00"
  ).getTime();

  if (Date.now() < scheduledTime) {
    return false;
  }

  const joinedUnits =
    tournament.mode === "SOLO"
      ? Number(tournament.playerCount ?? 0)
      : Number(tournament.teamCount ?? 0);

  const capacityUnits =
    tournament.mode === "SOLO"
      ? Number(tournament.max_players ?? 0)
      : Number(tournament.max_teams ?? 0);

  const missingUnits = Math.max(0, capacityUnits - joinedUnits);

  // Rollover / Pending is only an admin shortlist:
  // full matches or matches within 3 players/teams of capacity.
  // This does not change the actual rollover lifecycle.
  return joinedUnits > 0 && missingUnits <= 3;
}

function isRegistrationOpen(tournament) {
  if (!tournament?.registration_opens_at) return false;
  return Date.now() >= new Date(tournament.registration_opens_at).getTime();
}

function formatRegistrationOpenAt(value) {
  if (!value) return "";
  return new Date(value).toLocaleString("en-BD", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  });
}

function formatReleasedAt(value) {
  if (!value) return "";

  return new Date(value).toLocaleTimeString(
    "en-BD",
    {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Dhaka",
    }
  );
}

function statusStyle(status) {
  const colors = {
    STARTED: "#ff6b52",
    COMPLETED: "#8f8b92",
    CANCELLED: "#d96b6b",
    FULL: "#ffc064",
    REGISTRATION: "#77e39b",
  };

  return {
    padding: "6px 9px",
    borderRadius: "8px",
    background: "#1c191c",
    color:
      colors[status] || "#c7c3c8",
    fontSize: "9px",
    fontWeight: "900",
  };
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#0b0b0e",
    color: "#f7f7f8",
    padding: "20px 18px 40px",
    maxWidth: "760px",
    margin: "0 auto",
  },

  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    marginBottom: "20px",
  },

  headerActions: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
  },

  subtitle: {
    marginTop: "5px",
    color: "#858087",
    fontSize: "10px",
  },

  adminNav: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr 1fr 1fr 1fr",
    gap: "7px",
    marginBottom: "12px",
  },

  navButton: {
    padding: "10px 8px",
    border: "1px solid #30282c",
    borderRadius: "10px",
    background: "#151318",
    color: "#bdb5bd",
    fontSize: "10px",
    fontWeight: "900",
  },

  navPrimary: {
    padding: "10px 8px",
    border: "none",
    borderRadius: "10px",
    background: "linear-gradient(135deg, #ff7a2f, #e94231)",
    color: "#fff",
    fontSize: "10px",
    fontWeight: "900",
  },

  dayHeading: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "10px",
    margin: "10px 0 12px",
    color: "#fff",
    fontSize: "13px",
  },

  scheduleDateNote: {
    marginTop: "8px",
    padding: "10px 11px",
    borderRadius: "10px",
    background: "#101014",
    border: "1px solid #302b31",
    color: "#ff9a5c",
    fontSize: "11px",
    fontWeight: "900",
  },

  daySwitcher: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "10px",
    margin: "14px 0 10px",
  },

  dayButton: {
    padding: "13px 12px",
    borderRadius: "12px",
    border: "1px solid #302b31",
    background: "#151318",
    color: "#9e979f",
    fontWeight: "900",
    textAlign: "left",
  },

  dayButtonActive: {
    padding: "13px 12px",
    borderRadius: "12px",
    border: "1px solid #ff7130",
    background: "#241814",
    color: "#fff",
    fontWeight: "900",
    textAlign: "left",
    boxShadow: "0 0 0 1px rgba(255,113,48,.15)",
  },

  dayCount: {
    float: "right",
    color: "#ff9a5c",
    fontWeight: "900",
  },

  summaryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
    gap: "7px",
    marginBottom: "15px",
  },

  summaryCard: {
    padding: "10px 9px",
    borderRadius: "12px",
    background: "#121216",
    border: "1px solid #29272b",
  },

  summaryCardLabel: {
    color: "#77737b",
    fontSize: "8px",
    display: "block",
  },

  summaryCardValue: {
    display: "block",
    marginTop: "4px",
    color: "#ffc064",
    fontSize: "16px",
  },

  kicker: {
    color: "#ff7130",
    fontSize: "10px",
    fontWeight: "900",
    letterSpacing: "2px",
  },

  title: {
    margin: "5px 0 0",
    fontSize: "24px",
  },

  walletButton: {
    padding: "9px 12px",
    border: "1px solid #743021",
    borderRadius: "10px",
    background: "#291716",
    color: "#ffae6d",
    fontWeight: "900",
  },

  backButton: {
    border: "1px solid #5a2a20",
    borderRadius: "10px",
    background: "#1b1415",
    color: "#ff9b4a",
    padding: "10px 12px",
    fontWeight: "800",
  },

  message: {
    padding: "12px",
    marginBottom: "14px",
    borderRadius: "12px",
    background: "#171417",
    border: "1px solid #3b2928",
    color: "#ffc064",
    fontSize: "12px",
  },

  list: {
    display: "grid",
    gap: "11px",
  },

  card: {
    padding: "15px",
    borderRadius: "17px",
    background: "#121216",
    border: "1px solid #29272b",
  },

  cardTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "12px",
  },

  mode: {
    color: "#ff795f",
    fontSize: "9px",
    fontWeight: "900",
    letterSpacing: "1px",
  },

  cardTitle: {
    margin: "5px 0 0",
    fontSize: "17px",
  },

  meta: {
    display: "flex",
    gap: "12px",
    flexWrap: "wrap",
    marginTop: "11px",
    color: "#918d94",
    fontSize: "10px",
  },

  capacityMeta: {
    color: "#ffc064",
    fontWeight: "900",
  },

  registrationOpen: {
    color: "#77e39b",
    fontWeight: "900",
  },

  registrationClosed: {
    color: "#9e979f",
    fontWeight: "900",
  },

  createPanel: {
    marginBottom: "16px",
    padding: "15px",
    borderRadius: "17px",
    background: "#121216",
    border: "1px solid #4d2924",
  },

  createTitle: {
    margin: "5px 0 8px",
    fontSize: "17px",
  },

  createNote: {
    marginTop: "10px",
    color: "#858087",
    fontSize: "9px",
    lineHeight: 1.5,
  },

  adminCardActions: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "8px",
    marginTop: "13px",
  },

  roomButton: {
    width: "100%",
    marginTop: "13px",
    padding: "11px",
    border: "1px solid #71351f",
    borderRadius: "10px",
    background: "#241615",
    color: "#ff9b63",
    fontWeight: "900",
  },

  cancelButton: {
    width: "100%",
    marginTop: "9px",
    padding: "11px",
    border: "1px solid #71302b",
    borderRadius: "10px",
    background: "#261516",
    color: "#ff9f91",
    fontWeight: "900",
  },

  startButton: {
    width: "100%",
    marginTop: "9px",
    padding: "11px",
    border: "none",
    borderRadius: "10px",
    background:
      "linear-gradient(135deg, #ff7a2f, #e94231)",
    color: "#fff",
    fontWeight: "900",
  },

  roomPanel: {
    marginTop: "13px",
    padding: "14px",
    borderRadius: "15px",
    background: "#171315",
    border: "1px solid #4d2924",
  },

  roomPanelHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "10px",
    marginBottom: "12px",
  },

  roomKicker: {
    color: "#ff7130",
    fontSize: "8px",
    fontWeight: "900",
    letterSpacing: "1.5px",
  },

  roomTitle: {
    margin: "4px 0 0",
    fontSize: "15px",
  },

  closeButton: {
    border: "1px solid #3b3032",
    borderRadius: "8px",
    background: "#171519",
    color: "#a8a2a8",
    padding: "7px 9px",
    fontSize: "9px",
    fontWeight: "800",
  },

  label: {
    display: "grid",
    gap: "6px",
    marginTop: "10px",
    color: "#aaa4aa",
    fontSize: "10px",
    fontWeight: "800",
  },

  input: {
    width: "100%",
    boxSizing: "border-box",
    border: "1px solid #3b2c2e",
    borderRadius: "10px",
    background: "#0f0e11",
    color: "#fff",
    padding: "11px",
    outline: "none",
  },

  textarea: {
    width: "100%",
    minHeight: "78px",
    boxSizing: "border-box",
    resize: "vertical",
    border: "1px solid #3b2c2e",
    borderRadius: "10px",
    background: "#0f0e11",
    color: "#fff",
    padding: "11px",
    outline: "none",
    fontFamily: "inherit",
  },

  required: {
    color: "#ff7d70",
    fontSize: "9px",
    marginLeft: "5px",
  },

  modalBackdrop: {
    position: "fixed",
    inset: 0,
    zIndex: 50,
    background: "rgba(0,0,0,.72)",
    display: "grid",
    placeItems: "center",
    padding: "18px",
  },

  modal: {
    width: "100%",
    maxWidth: "430px",
    boxSizing: "border-box",
    padding: "18px",
    borderRadius: "18px",
    background: "#171417",
    border: "1px solid #5a302a",
    boxShadow: "0 18px 60px rgba(0,0,0,.45)",
  },

  modalKicker: {
    color: "#ff7130",
    fontSize: "9px",
    fontWeight: "900",
    letterSpacing: "1.5px",
  },

  modalTitle: {
    margin: "6px 0 0",
    fontSize: "18px",
  },

  modalText: {
    margin: "8px 0 2px",
    color: "#9a929a",
    fontSize: "11px",
    lineHeight: 1.55,
  },

  modalActions: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "8px",
    marginTop: "14px",
  },

  modalKeep: {
    padding: "11px",
    border: "1px solid #3b3032",
    borderRadius: "10px",
    background: "#141217",
    color: "#c6c0c6",
    fontWeight: "900",
  },

  modalCancel: {
    padding: "11px",
    border: "none",
    borderRadius: "10px",
    background: "#8e2d2d",
    color: "#fff",
    fontWeight: "900",
  },

  roomActions: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "8px",
    marginTop: "12px",
  },

  saveButton: {
    padding: "11px",
    border: "none",
    borderRadius: "10px",
    background:
      "linear-gradient(135deg, #ff7a2f, #e94231)",
    color: "#fff",
    fontWeight: "900",
  },

  releaseButton: {
    padding: "11px",
    border: "1px solid #743021",
    borderRadius: "10px",
    background: "#291716",
    color: "#ffae6d",
    fontWeight: "900",
  },

  releaseInfo: {
    marginTop: "10px",
    color: "#858087",
    fontSize: "9px",
    lineHeight: 1.5,
  },

  roomLoading: {
    padding: "12px",
    color: "#8f8c93",
    fontSize: "11px",
  },

  empty: {
    padding: "18px",
    borderRadius: "15px",
    background: "#121216",
    border: "1px solid #29272b",
    color: "#8f8c93",
  },
};