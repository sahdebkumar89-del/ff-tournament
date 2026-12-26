import { App as CapacitorApp } from "@capacitor/app";
import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import logo from "./logo.png.png";
import "./styles/visualPolish.css";
import "./styles/premiumDesign.css";
import "./styles/walletProfilePolish.css";
import Login from "./pages/user/Auth/Login.jsx";
import AdminLogin from "./pages/admin/Auth/AdminLogin.jsx";
import Signup from "./pages/user/Auth/Signup.jsx";
import BottomNav from "./components/common/BottomNav.jsx";
const Tournaments = lazy(() => import("./pages/user/Tournaments/Tournaments.jsx"));
const HelpInbox = lazy(() => import("./pages/user/HelpInbox/HelpInbox.jsx"));
const TournamentDetails = lazy(() => import("./pages/user/Tournaments/TournamentDetails.jsx"));
const MyTournaments = lazy(() => import("./pages/user/MyTournaments/MyTournaments.jsx"));
const Profile = lazy(() => import("./pages/user/Profile/Profile.jsx"));
const Wallet = lazy(() => import("./pages/user/Wallet/Wallet.jsx"));
const Notifications = lazy(() => import("./pages/user/Notifications/Notifications.jsx"));
const Room = lazy(() => import("./pages/user/Room/Room.jsx"));
const AdminTournaments = lazy(() => import("./pages/admin/Tournaments/AdminTournaments.jsx"));
import UpdatePrompt from "./components/common/UpdatePrompt.jsx";
import DownloadPage from "./components/common/DownloadPage.jsx";
import { useAuthContext } from "./app/providers/AuthProvider.jsx";
import { useTournaments } from "./hooks/useTournaments.js";
import { useClock } from "./hooks/useClock.js";
import { supabase } from "./lib/supabase/client.js";
import { requestNativeBackChild } from "./hooks/useNativeBack.js";

const unreadNotificationCounts = new Map();

function PageLoading() {
  return (
    <div role="status" aria-live="polite" style={styles.loadingPage}>
      Loading FF Tournament...
    </div>
  );
}

class PageErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main role="alert" aria-live="assertive" style={styles.pageError}>
          <div style={styles.pageErrorKicker}>SCREEN ERROR</div>
          <h2 style={styles.pageErrorTitle}>This screen could not be opened.</h2>
          <p style={styles.pageErrorText}>
            Reload the app to try opening this screen again. Your saved account and tournament data are not changed.
          </p>
          <button type="button" onClick={() => window.location.reload()} style={styles.pageErrorButton}>
            Reload App
          </button>
        </main>
      );
    }

    return this.props.children;
  }
}

export default function App() {
  const { user, loading: authLoading } = useAuthContext();
  const isAdminLoginPath = window.location.pathname === "/admin-login";
  const isAdminPath = window.location.pathname === "/admin";

  const [authPage, setAuthPage] = useState("login");
  const [role, setRole] = useState(null);
  const [roleLoading, setRoleLoading] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);

  useEffect(() => {
    const listener = CapacitorApp.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
      } else {
        window.dispatchEvent(new Event("ff-native-back"));
      }
    });

    return () => {
      listener.then((handle) => handle.remove());
    };
  }, []);

  if (authLoading) {
    return (
      <div style={styles.loadingPage}>
        Loading FF Tournament...
      </div>
    );
  }

  if (window.location.pathname === "/download") {
    return <DownloadPage />;
  }

  if (!user) {
    if (isAdminLoginPath) {
      return <AdminLogin />;
    }

    return authPage === "signup" ? (
      <Signup
        onBackToLogin={() => setAuthPage("login")}
      />
    ) : (
      <Login
        onCreateAccount={() => setAuthPage("signup")}
      />
    );
  }

  if (isAdminLoginPath || isAdminPath) {
    return (
      <AuthenticatedApp
        user={user}
        role={role}
        setRole={setRole}
        roleLoading={roleLoading}
        setRoleLoading={setRoleLoading}
        showAdmin={true}
        setShowAdmin={setShowAdmin}
      />
    );
  }


  return (
    <AuthenticatedApp
      user={user}
      role={role}
      setRole={setRole}
      roleLoading={roleLoading}
      setRoleLoading={setRoleLoading}
      showAdmin={showAdmin}
      setShowAdmin={setShowAdmin}
    />
  );
}

function AuthenticatedApp({
  user,
  role,
  setRole,
  roleLoading,
  setRoleLoading,
  showAdmin,
  setShowAdmin,
}) {
  useEffect(() => {
    let active = true;

    async function loadRole() {
      setRoleLoading(true);

      const { data, error } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (!active) return;

      if (error) {
        setRole("USER");
      } else {
        setRole(data?.role || "USER");
      }

      setRoleLoading(false);
    }

    loadRole();

    return () => {
      active = false;
    };
  }, [user.id, setRole, setRoleLoading]);

  if (roleLoading || !role) {
    return (
      <div style={styles.loadingPage}>
        Loading FF Tournament...
      </div>
    );
  }

  if (showAdmin && role === "ADMIN") {
    return (
      <PageErrorBoundary>
        <Suspense fallback={<PageLoading />}>
          <AdminTournaments
            onBack={() => setShowAdmin(false)}
          />
        </Suspense>
      </PageErrorBoundary>
    );
  }

  return (
    <PageErrorBoundary>
      <Home
        userId={user.id}
        isAdmin={role === "ADMIN"}
        onOpenAdmin={() => setShowAdmin(true)}
      />
    </PageErrorBoundary>
  );
}

function Home({ userId, isAdmin, onOpenAdmin }) {
  const [activePage, setActivePage] =
    useState("home");

  const [selectedTournament, setSelectedTournament] =
    useState(null);

  const {
    tournaments,
    loading,
    error,
  } = useTournaments(
    userId,
    activePage === "home" && !selectedTournament
  );

  const [balance, setBalance] = useState(0);

  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const handleBack = () => {
      if (requestNativeBackChild()) return;

      if (selectedTournament) {
        setSelectedTournament(null);
        return;
      }

      setActivePage((current) => {
        if (current !== "home") return "home";
        CapacitorApp.exitApp();
        return current;
      });
    };

    window.addEventListener("ff-native-back", handleBack);
    return () => window.removeEventListener("ff-native-back", handleBack);
  }, [selectedTournament]);

  useEffect(() => {
    const pageByDeepLink = {
      "/my-tournaments": "my-tournaments",
      "/room": "room",
      "/wallet": "wallet",
      "/notifications": "notifications",
    };

    function handleNotificationDeepLink(event) {
      const page = pageByDeepLink[event.detail?.deepLink];
      if (!page) return;

      setSelectedTournament(null);
      setActivePage(page);
    }

    window.addEventListener("ff-notification-deeplink", handleNotificationDeepLink);
    return () => window.removeEventListener("ff-notification-deeplink", handleNotificationDeepLink);
  }, []);

  useEffect(() => {
    if (activePage !== "home" || selectedTournament) return undefined;

    const nextBoundary = getNextRegistrationBoundary(tournaments, now);

    if (!Number.isFinite(nextBoundary)) return undefined;

    const delay = Math.max(0, nextBoundary - Date.now() + 25);
    const timer = window.setTimeout(() => {
      setNow(Date.now());
    }, delay);

    return () => {
      window.clearTimeout(timer);
    };
  }, [activePage, selectedTournament, tournaments, now]);

  useEffect(() => {
    let active = true;

    async function loadBalance() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) return;

      const { data } = await supabase
        .from("wallets")
        .select("balance")
        .eq("user_id", user.id)
        .maybeSingle();

      if (active && data) {
        setBalance(Number(data.balance) || 0);
      }
    }

    loadBalance();

    return () => {
      active = false;
    };
  }, []);

  const handlePageChange = useCallback((page) => {
    setSelectedTournament(null);
    setActivePage(page);
  }, []);

  const registrationTournaments = useMemo(
    () =>
      (tournaments || [])
        .filter((tournament) => tournament.status === "REGISTRATION")
        .sort(
          (a, b) =>
            tournamentStartTimestamp(a) -
            tournamentStartTimestamp(b)
        ),
    [tournaments]
  );

  const nextByMode = useMemo(() => {
    const result = {
      SOLO: null,
      DUO: null,
      SQUAD: null,
    };

    for (const tournament of registrationTournaments) {
      if (
        !result[tournament.mode] &&
        isRegistrationOpen(tournament, now)
      ) {
        result[tournament.mode] = tournament;
      }

      if (result.SOLO && result.DUO && result.SQUAD) break;
    }

    return result;
  }, [registrationTournaments, now]);

  const liveTournament = useMemo(
    () =>
      (tournaments || []).find(
        (tournament) => tournament.status === "STARTED"
      ),
    [tournaments]
  );

  if (selectedTournament) {
    return (
      <div className="ff-app ff-user-shell" style={styles.app}>
        <Suspense fallback={<PageLoading />}>
          <TournamentDetails
            tournament={selectedTournament}
            onBack={() => setSelectedTournament(null)}
          />
        </Suspense>

        <BottomNav
          activePage={activePage}
          onChange={handlePageChange}
        />
      </div>
    );
  }

  return (
    <div className="ff-user-shell" style={styles.app}>
      {activePage === "home" && (
        <header className="ff-user-header" style={styles.header}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <img src={logo} alt="FF Tournament" style={styles.headerLogo} />
            <div>
              <div style={styles.brandKicker}>
                FF TOURNAMENT
              </div>

              <h1 style={styles.headerTitle}>
                Battle Royale
              </h1>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                style={styles.adminButton}
              >
                Admin
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setActivePage("notifications")
              }
              style={styles.notificationButton}
              aria-label="Notifications"
            >
              <span style={styles.bell}>♢</span>

              <UnreadNotificationBadge key={userId} userId={userId} />
            </button>
          </div>
        </header>
      )}

      <main className={activePage === "home" ? "ff-user-main ff-home-dashboard" : "ff-user-main"} style={styles.main}>
        {activePage === "home" && (
          <>
            <section className="ff-home-wallet-card" style={styles.walletCard}>
              <div>
                <div className="ff-home-wallet-kicker" style={styles.cardKicker}>
                  WALLET BALANCE
                </div>

                <div className="ff-home-balance" style={styles.balance}>
                  ৳{balance.toFixed(2)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActivePage("wallet")}
                style={styles.walletButton}
              >
                Wallet
              </button>
            </section>

            <section className="ff-home-section ff-home-upcoming" style={styles.section}>
              <div style={styles.sectionHeader}>
                <div>
                  <div className="ff-home-section-kicker" style={styles.sectionKicker}>
                    UP NEXT
                  </div>

                  <h2 style={styles.sectionTitle}>
                    Next Match for Registration
                  </h2>
                </div>

                <span style={styles.brBadge}>
                  BR ONLY
                </span>
              </div>

              {loading && (
                <div style={styles.statusCard}>
                  Loading matches...
                </div>
              )}

              {error && (
                <div style={styles.statusCard}>
                  Unable to load matches right now.
                </div>
              )}

              {!loading && !error && (
                <div className="ff-home-mode-grid" style={styles.modeGrid}>
                  {["SOLO", "DUO", "SQUAD"].map((mode) => {
                    const tournament = nextByMode[mode];

                    return (
                      <article
                        key={mode}
                        className={`ff-home-match-card ff-home-match-${mode.toLowerCase()}`}
                        style={styles.matchCard}
                      >
                        <div style={styles.matchTop}>
                          <span style={styles.modeBadge}>
                            {mode}
                          </span>

                          {tournament && (
                            <span
                              style={styles.openBadge}
                            >
                              OPEN
                            </span>
                          )}
                        </div>

                        {tournament ? (
                          <>
                            <div className="ff-home-match-time"
                              style={styles.matchTime}
                            >
                              {formatTime(
                                tournament.scheduled_start_time
                              )}
                            </div>

                            <div className="ff-home-match-meta"
                              style={styles.matchMeta}
                            >
                              Entry{" "}
                              <strong>
                                ৳
                                {Number(
                                  tournament.entry_fee
                                ).toFixed(0)}
                              </strong>
                            </div>

                            <div className="ff-home-match-meta"
                              style={styles.matchMeta}
                            >
                              Prize{" "}
                              <strong>
                                ৳
                                {Number(
                                  tournament.first_prize
                                ).toFixed(0)}
                              </strong>
                            </div>

                            <div className="ff-home-countdown"
                              style={styles.countdown}
                            >
                              <RegistrationCountdown tournament={tournament} />
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setSelectedTournament(
                                  tournament
                                )
                              }
                              style={styles.joinButton}
                            >
                              View & Join
                            </button>
                          </>
                        ) : (
                          <div style={styles.noMatch}>
                            No registration slot available.
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setActivePage("tournaments")}
                style={styles.allTournamentsButton}
              >
                <span>
                  <strong style={styles.allTournamentsTitle}>
                    🏆 View All Tournaments
                  </strong>
                  <span style={styles.allTournamentsText}>
                    See all Solo, Duo & Squad tournaments
                  </span>
                </span>
                <span style={styles.allTournamentsArrow}>→</span>
              </button>
            <button
              type="button"
              onClick={() => setActivePage("help-inbox")}
              style={styles.helpInboxButton}
            >
              <span>
                <strong style={styles.helpInboxTitle}>📩 Help Inbox</strong>
                <span style={styles.helpInboxText}>Contact Admin about a problem or payment issue</span>
              </span>
              <span style={styles.allTournamentsArrow}>→</span>
            </button>
            </section>

            <section className="ff-home-section ff-home-live-section" style={styles.section}>
              <div style={styles.sectionHeader}>
                <div>
                  <div className="ff-home-section-kicker" style={styles.sectionKicker}>
                    LIVE NOW
                  </div>

                  <h2 style={styles.sectionTitle}>
                    Live Tournament
                  </h2>
                </div>
              </div>

              {liveTournament ? (
                <article style={styles.liveCard}>
                  <div>
                    <span style={styles.liveBadge}>
                      ● LIVE
                    </span>

                    <h3 style={styles.liveTitle}>
                      {liveTournament.mode} • Battle Royale
                    </h3>

                    <p style={styles.liveText}>
                      Match is currently running. Room
                      access is available to joined players.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActivePage("room")}
                    style={styles.liveButton}
                  >
                    Open Room
                  </button>
                </article>
              ) : (
                <div style={styles.emptyLive}>
                  <span style={styles.emptyLiveIcon}>
                    ◉
                  </span>

                  <div>
                    <strong>
                      No live tournament right now
                    </strong>

                    <p>
                      The next live match will appear here
                      automatically.
                    </p>
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        {activePage === "tournaments" && (
          <Suspense fallback={<PageLoading />}><Tournaments userId={userId} /></Suspense>
        )}

        {activePage === "help-inbox" && <Suspense fallback={<PageLoading />}><HelpInbox /></Suspense>}

        {activePage === "my-tournaments" && (
          <Suspense fallback={<PageLoading />}><MyTournaments /></Suspense>
        )}

        {activePage === "room" && <Suspense fallback={<PageLoading />}><Room /></Suspense>}

        {activePage === "wallet" && <Suspense fallback={<PageLoading />}><Wallet /></Suspense>}

        {activePage === "profile" && <Suspense fallback={<PageLoading />}><Profile /></Suspense>}

        {activePage === "notifications" && (
          <Suspense fallback={<PageLoading />}><Notifications /></Suspense>
        )}
      </main>

      <UpdatePrompt />

      <BottomNav
        activePage={activePage}
        onChange={handlePageChange}
      />
    </div>
  );
}

const UnreadNotificationBadge = React.memo(function UnreadNotificationBadge({ userId }) {
  const [unreadNotifications, setUnreadNotifications] = useState(
    () => unreadNotificationCounts.get(userId) ?? 0
  );

  useEffect(() => {
    let active = true;

    function updateUnreadCount(value) {
      unreadNotificationCounts.set(userId, value);
      setUnreadNotifications(value);
    }

    let requestActive = false;

    async function loadUnreadNotifications() {
      if (requestActive) return;
      requestActive = true;

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) return;

        const { data: notificationRows } = await supabase
          .from("notifications")
          .select("id")
          .eq("recipient_user_id", user.id)
          .limit(100);

        const ids = (notificationRows || []).map((item) => item.id);

        if (!ids.length) {
          if (active) updateUnreadCount(0);
          return;
        }

        const { data: readRows } = await supabase
          .from("notification_reads")
          .select("notification_id")
          .eq("user_id", user.id)
          .in("notification_id", ids);

        if (!active) return;

        const readIds = new Set(
          (readRows || []).map((item) => item.notification_id)
        );

        updateUnreadCount(
          ids.filter((id) => !readIds.has(id)).length
        );
      } catch {
        // Keep the last known count when a refresh temporarily fails.
      } finally {
        requestActive = false;
      }
    }

    loadUnreadNotifications();

    const timer = window.setInterval(loadUnreadNotifications, 15000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [userId]);

  return (
    <span style={styles.notificationDot}>
      {unreadNotifications > 99 ? "99+" : unreadNotifications}
    </span>
  );
});

const RegistrationCountdown = React.memo(function RegistrationCountdown({ tournament }) {
  const now = useClock();
  return registrationCountdown(tournament, now);
});

function getNextRegistrationBoundary(tournaments, now) {
  let nextBoundary = Number.POSITIVE_INFINITY;

  for (const tournament of tournaments || []) {
    if (tournament?.status !== "REGISTRATION") continue;

    const start = tournamentStartTimestamp(tournament);
    if (!Number.isFinite(start)) continue;

    const registrationOpen = tournament.registration_opens_at
      ? new Date(tournament.registration_opens_at).getTime()
      : Number.NEGATIVE_INFINITY;
    const registrationClose = start - 30 * 60 * 1000;

    if (
      Number.isFinite(registrationOpen) &&
      registrationOpen > now &&
      registrationOpen < registrationClose
    ) {
      nextBoundary = Math.min(nextBoundary, registrationOpen);
    }

    if (registrationClose > now) {
      nextBoundary = Math.min(nextBoundary, registrationClose);
    }
  }

  return nextBoundary;
}

function formatTime(value) {
  if (!value) return "—";
  return value.slice(0, 5);
}

function tournamentStartTimestamp(tournament) {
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

function isRegistrationOpen(tournament, now) {
  if (
    !tournament ||
    tournament.status !== "REGISTRATION"
  ) {
    return false;
  }

  const start = tournamentStartTimestamp(tournament);

  if (!Number.isFinite(start) || now >= start) {
    return false;
  }

  const registrationOpen =
    tournament.registration_opens_at
      ? new Date(
          tournament.registration_opens_at
        ).getTime()
      : Number.NEGATIVE_INFINITY;

  const registrationClose =
    start - 30 * 60 * 1000;

  return (
    now >= registrationOpen &&
    now < registrationClose
  );
}

function registrationCountdown(tournament, now) {
  const start = tournamentStartTimestamp(tournament);

  if (!Number.isFinite(start)) {
    return "Registration open";
  }

  const remaining = start - now;

  if (remaining > 30 * 60 * 1000) {
    return "Registration open";
  }

  if (remaining > 0) {
    return `Closes in ${formatCountdown(remaining)}`;
  }

  return "Registration closed";
}

function formatCountdown(ms) {
  const total = Math.max(
    0,
    Math.floor(ms / 1000)
  );

  const hours = Math.floor(total / 3600);

  const minutes = Math.floor(
    (total % 3600) / 60
  );

  const seconds = total % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return `${minutes}m ${seconds}s`;
}

const styles = {
  pageError: {
    minHeight: "100svh",
    display: "grid",
    alignContent: "center",
    justifyItems: "center",
    gap: "10px",
    padding: "28px",
    textAlign: "center",
    color: "#f7f7f8",
    background: "#0d0c10",
  },
  pageErrorKicker: { color: "#ff8a4d", fontSize: "10px", fontWeight: "900", letterSpacing: "2px" },
  pageErrorTitle: { margin: 0, fontSize: "21px" },
  pageErrorText: { maxWidth: "360px", margin: 0, color: "#aaa4a8", fontSize: "13px", lineHeight: 1.6 },
  pageErrorButton: { marginTop: "8px", padding: "12px 18px", border: 0, borderRadius: "12px", background: "linear-gradient(135deg,#ff7a2f,#e84231)", color: "#fff", fontWeight: "900" },
  loadingPage: {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    background: "#0b0b0e",
    color: "#f7f7f8",
  },

  app: {
    minHeight: "100vh",
    paddingBottom: "86px",
    background: "#0b0b0e",
    color: "#f7f7f8",
  },

  header: {
    maxWidth: "760px",
    margin: "0 auto",
    padding: "20px 18px 16px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },

  brandKicker: {
    color: "#ff7130",
    fontSize: "10px",
    fontWeight: "900",
    letterSpacing: "2px",
  },

  headerLogo: { width: "46px", height: "46px", borderRadius: "12px", objectFit: "cover", border: "1px solid #4b2925", boxShadow: "0 6px 18px rgba(0,0,0,.25)" },
  headerTitle: {
    margin: "5px 0 0",
    fontSize: "26px",
    letterSpacing: "-.5px",
  },

  adminButton: {
    border: "1px solid #71351f",
    borderRadius: "10px",
    background: "#1b1415",
    color: "#ff9b4a",
    padding: "9px 10px",
    fontSize: "10px",
    fontWeight: "900",
  },

  notificationButton: {
    position: "relative",
    width: "44px",
    height: "44px",
    borderRadius: "14px",
    border: "1px solid #35272a",
    background: "#151216",
    color: "#ff9b4a",
  },

  bell: {
    fontSize: "25px",
    lineHeight: 1,
  },

  notificationDot: {
    position: "absolute",
    top: "-4px",
    right: "-4px",
    minWidth: "18px",
    height: "18px",
    padding: "0 4px",
    borderRadius: "9px",
    background: "#ef3f31",
    color: "#fff",
    fontSize: "9px",
    fontWeight: "900",
    display: "grid",
    placeItems: "center",
  },

  main: {
    maxWidth: "760px",
    margin: "0 auto",
    padding: "0 18px 30px",
  },

  walletCard: {
    padding: "18px",
    borderRadius: "20px",
    background:
      "linear-gradient(135deg, #241613, #141114)",
    border: "1px solid #5a2a20",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    marginBottom: "24px",
  },

  cardKicker: {
    color: "#a59b9b",
    fontSize: "10px",
    fontWeight: "800",
    letterSpacing: "1.4px",
  },

  balance: {
    marginTop: "6px",
    fontSize: "27px",
    fontWeight: "900",
    color: "#ffc064",
  },

  walletButton: {
    border: "1px solid #71351f",
    borderRadius: "11px",
    background: "#261714",
    color: "#ff9b4a",
    padding: "10px 13px",
    fontWeight: "800",
  },

  section: {
    marginBottom: "25px",
  },

  sectionHeader: {
    display: "flex",
    alignItems: "end",
    justifyContent: "space-between",
    gap: "12px",
    marginBottom: "13px",
  },

  sectionKicker: {
    color: "#ff7130",
    fontSize: "9px",
    fontWeight: "900",
    letterSpacing: "1.8px",
  },

  sectionTitle: {
    margin: "4px 0 0",
    fontSize: "19px",
  },

  brBadge: {
    padding: "6px 8px",
    borderRadius: "8px",
    background: "#241719",
    color: "#ff8964",
    fontSize: "9px",
    fontWeight: "900",
  },

  modeGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(3, minmax(0, 1fr))",
    gap: "10px",
  },

  matchCard: {
    padding: "13px",
    borderRadius: "17px",
    background: "#121216",
    border: "1px solid #29272b",
    minWidth: 0,
  },

  matchTop: {
    display: "flex",
    justifyContent: "space-between",
    gap: "5px",
  },

  modeBadge: {
    padding: "5px 7px",
    borderRadius: "7px",
    background: "#311919",
    color: "#ff795f",
    fontSize: "9px",
    fontWeight: "900",
  },

  openBadge: {
    color: "#77e39b",
    fontSize: "8px",
    fontWeight: "900",
  },

  matchTime: {
    marginTop: "13px",
    fontSize: "20px",
    fontWeight: "900",
  },

  matchMeta: {
    marginTop: "7px",
    color: "#88868c",
    fontSize: "10px",
  },

  countdown: {
    marginTop: "10px",
    color: "#ffad68",
    fontSize: "9px",
    fontWeight: "800",
    minHeight: "14px",
  },

  helpInboxButton: {
    width: "100%",
    marginTop: "10px",
    padding: "11px 14px",
    border: "1px solid #3b2a28",
    borderRadius: "12px",
    background: "#151216",
    color: "#f7f7f8",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    textAlign: "left",
  },
  helpInboxTitle: {
    display: "block",
    color: "#ff9b5a",
    fontSize: "11px",
    fontWeight: "900",
  },
  helpInboxText: {
    display: "block",
    marginTop: "3px",
    color: "#85828a",
    fontSize: "9px",
  },

  allTournamentsButton: {
    width: "100%",
    marginTop: "12px",
    padding: "13px 14px",
    border: "1px solid #5a2a20",
    borderRadius: "13px",
    background: "#171216",
    color: "#f7f7f8",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    textAlign: "left",
  },

  allTournamentsTitle: {
    display: "block",
    color: "#ff9b4a",
    fontSize: "12px",
    fontWeight: "900",
  },

  allTournamentsText: {
    display: "block",
    marginTop: "3px",
    color: "#85828a",
    fontSize: "9px",
  },

  allTournamentsArrow: {
    color: "#ff7130",
    fontSize: "20px",
    fontWeight: "900",
  },

  joinButton: {
    width: "100%",
    marginTop: "11px",
    padding: "10px 6px",
    border: "none",
    borderRadius: "10px",
    background:
      "linear-gradient(135deg, #ff7a2f, #e94231)",
    color: "#fff",
    fontSize: "10px",
    fontWeight: "900",
  },

  noMatch: {
    marginTop: "15px",
    color: "#77757c",
    fontSize: "10px",
    lineHeight: 1.4,
  },

  liveCard: {
    padding: "17px",
    borderRadius: "18px",
    background:
      "linear-gradient(135deg, #241416, #151216)",
    border: "1px solid #61302b",
  },

  liveBadge: {
    color: "#ff6b52",
    fontSize: "9px",
    fontWeight: "900",
    letterSpacing: "1px",
  },

  liveTitle: {
    margin: "7px 0 0",
    fontSize: "18px",
  },

  liveText: {
    margin: "7px 0 13px",
    color: "#96939a",
    fontSize: "12px",
    lineHeight: 1.5,
  },

  liveButton: {
    width: "100%",
    padding: "11px",
    border: "1px solid #753021",
    borderRadius: "10px",
    background: "#281714",
    color: "#ff9e63",
    fontWeight: "800",
  },

  emptyLive: {
    padding: "16px",
    borderRadius: "16px",
    border: "1px solid #29272b",
    background: "#111115",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    color: "#b7b4bb",
  },

  emptyLiveIcon: {
    color: "#ff7130",
    fontSize: "22px",
  },

  statusCard: {
    padding: "16px",
    borderRadius: "15px",
    background: "#121216",
    border: "1px solid #29272b",
    color: "#8f8c93",
    fontSize: "12px",
  },
};
