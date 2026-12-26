import React from "react";

const items = [
  { id: "home", label: "Home", icon: "home" },
  { id: "tournaments", label: "Tournaments", icon: "trophy" },
  { id: "my-tournaments", label: "My Matches", icon: "layers" },
  { id: "wallet", label: "Wallet", icon: "wallet" },
  { id: "profile", label: "Profile", icon: "user" },
];

const paths = {
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
  trophy: <><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" /><path d="M7 6H4v2a4 4 0 0 0 4 4M17 6h3v2a4 4 0 0 1-4 4" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
  wallet: <><rect x="3" y="5" width="18" height="15" rx="3" /><path d="M3 9h18M16 14h2" /><path d="M6 5V4a2 2 0 0 1 2-2h10" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
};

function NavIcon({ name, active }) {
  return (
    <svg className={`ff-nav-svg${active ? " is-active" : ""}`} viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

function BottomNav({ activePage, onChange }) {
  return (
    <nav className="ff-bottom-nav" style={styles.nav} aria-label="Primary navigation">
      <div className="ff-bottom-nav-inner" style={styles.inner}>
        {items.map((item) => {
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-current={active ? "page" : undefined}
              aria-label={item.label}
              style={{ ...styles.button, ...(active ? styles.activeButton : {}) }}
            >
              <span className="ff-nav-icon" style={styles.icon}>
                <NavIcon name={item.icon} active={active} />
              </span>
              <span className="ff-nav-label" style={{ ...styles.label, ...(active ? styles.activeLabel : {}) }}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export default React.memo(BottomNav);

const styles = {
  nav: {
    position: "fixed",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
    padding: "7px 10px calc(7px + env(safe-area-inset-bottom))",
    background: "rgba(13, 12, 15, .97)",
    borderTop: "1px solid #2b2729",
    backdropFilter: "blur(14px)",
  },
  inner: {
    width: "100%",
    maxWidth: "620px",
    margin: "0 auto",
    display: "grid",
    gridTemplateColumns: "repeat(5, 1fr)",
  },
  button: {
    border: "none",
    background: "transparent",
    color: "#77747b",
    padding: "6px 2px",
    minHeight: "50px",
    display: "grid",
    justifyItems: "center",
    alignContent: "center",
    gap: "5px",
    borderRadius: "13px",
    cursor: "pointer",
  },
  activeButton: { color: "#ff9b55", background: "rgba(255,138,36,.09)" },
  icon: { width: "23px", height: "23px", display: "grid", placeItems: "center" },
  label: { fontSize: "10px", fontWeight: "700", whiteSpace: "nowrap", letterSpacing: ".05px" },
  activeLabel: { color: "#ffb16e", fontWeight: "850" },
};
