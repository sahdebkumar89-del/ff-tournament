import React, { useEffect, useState } from "react";

const STORAGE_KEYS = {
  motion: "ff-preference-reduced-motion",
  density: "ff-preference-compact-layout",
};

function readPreference(key) {
  try { return localStorage.getItem(key) === "true"; }
  catch { return false; }
}

export default function AppPreferences() {
  const [reducedMotion, setReducedMotion] = useState(() => readPreference(STORAGE_KEYS.motion));
  const [compactLayout, setCompactLayout] = useState(() => readPreference(STORAGE_KEYS.density));

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("ff-reduced-motion", reducedMotion);
    try { localStorage.setItem(STORAGE_KEYS.motion, String(reducedMotion)); } catch {}
  }, [reducedMotion]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("ff-compact-layout", compactLayout);
    try { localStorage.setItem(STORAGE_KEYS.density, String(compactLayout)); } catch {}
  }, [compactLayout]);

  return (
    <section className="ff-app-preferences" aria-labelledby="ff-app-preferences-title">
      <div className="ff-preferences-heading">
        <div>
          <div className="ff-preferences-kicker">PERSONALIZATION</div>
          <h2 id="ff-app-preferences-title">App Preferences</h2>
          <p>Adjust how FF Tournament feels on this device.</p>
        </div>
        <span className="ff-preferences-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9M13 4v6M7 14v6" /></svg>
        </span>
      </div>

      <PreferenceToggle
        title="Reduce motion"
        description="Minimize transitions and animated effects."
        checked={reducedMotion}
        onChange={setReducedMotion}
      />
      <div className="ff-preferences-divider" />
      <PreferenceToggle
        title="Compact layout"
        description="Use tighter spacing to show more information on screen."
        checked={compactLayout}
        onChange={setCompactLayout}
      />
      <p className="ff-preferences-footnote">Preferences are saved on this device and do not change your account or tournament data.</p>
    </section>
  );
}

function PreferenceToggle({ title, description, checked, onChange }) {
  return (
    <label className="ff-preference-row">
      <span className="ff-preference-copy">
        <strong>{title}</strong>
        <small>{description}</small>
      </span>
      <input
        className="ff-preference-switch-input"
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="ff-preference-switch" aria-hidden="true"><span /></span>
    </label>
  );
}
