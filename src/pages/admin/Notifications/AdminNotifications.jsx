import React, { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase/client.js";

export default function AdminNotifications({ onBack }) {
  const [audience, setAudience] = useState("EVERYONE");
  const [type, setType] = useState("ANNOUNCEMENT");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [deepLink, setDeepLink] = useState("");
  const [tournamentId, setTournamentId] = useState("");
  const [userIds, setUserIds] = useState("");
  const [tournaments, setTournaments] = useState([]);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadTournamentOptions() {
      try {
        const { data, error } = await supabase.from("tournaments")
          .select("id,mode,tournament_date,scheduled_start_time")
          .order("tournament_date", { ascending: false })
          .order("scheduled_start_time", { ascending: false })
          .limit(100);
        if (error) throw error;
        if (active) setTournaments(data || []);
      } catch (loadError) {
        if (active) setMessage(loadError?.message || "Unable to load tournament options.");
      }
    }

    loadTournamentOptions();
    return () => {
      active = false;
    };
  }, []);

  async function sendNotification() {
    setMessage("");
    if (!title.trim() || !body.trim()) {
      setMessage("Title and message are required.");
      return;
    }
    if (audience === "TOURNAMENT" && !tournamentId) {
      setMessage("Select a tournament.");
      return;
    }
    const ids = userIds.split(/[\s,]+/).map((id)=>id.trim()).filter(Boolean);
    if (audience === "USERS" && !ids.length) {
      setMessage("Enter at least one user ID.");
      return;
    }

    setSending(true);
    try {
      const { data, error } = await supabase.rpc("admin_send_notification", {
        p_audience: audience,
        p_title: title.trim(),
        p_body: body.trim(),
        p_notification_type: type,
        p_deep_link: deepLink.trim() || null,
        p_tournament_id: tournamentId ? Number(tournamentId) : null,
        p_user_ids: audience === "USERS" ? ids : null,
      });

      if (error) throw error;

      setMessage(`Notification sent to ${Number(data) || 0} user(s).`);
      setTitle("");
      setBody("");
      setDeepLink("");
      setUserIds("");
    } catch (sendError) {
      setMessage(sendError?.message || "Unable to send this notification.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="ff-admin-notifications" style={styles.page}>
      <div className="ff-admin-screen-header" style={styles.header}>
        <div><div style={styles.kicker}>ADMIN PANEL</div><h1 style={styles.title}>Send Notification</h1></div>
        <button type="button" onClick={onBack} style={styles.back}>Back</button>
      </div>

      {message && <div style={styles.message} role="status" aria-live="polite">{message}</div>}

      <section className="ff-admin-notification-form" style={styles.card}>
        <label style={styles.label}>Audience
          <select value={audience} onChange={(e)=>setAudience(e.target.value)} style={styles.input}>
            <option value="EVERYONE">Everyone</option>
            <option value="TOURNAMENT">Tournament Participants</option>
            <option value="USERS">Selected Users</option>
          </select>
        </label>

        <label style={styles.label}>Notification Type
          <select value={type} onChange={(e)=>setType(e.target.value)} style={styles.input}>
            {["ANNOUNCEMENT","MATCH_REMINDER","ROOM_RELEASED","RESULT_PUBLISHED","WALLET","PAYMENT","CANCELLATION","REFUND","SECURITY"].map((v)=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}
          </select>
        </label>

        {audience === "TOURNAMENT" && (
          <label style={styles.label}>Tournament
            <select value={tournamentId} onChange={(e)=>setTournamentId(e.target.value)} style={styles.input}>
              <option value="">Select tournament</option>
              {tournaments.map((t)=><option key={t.id} value={t.id}>#{t.id} • {t.mode} • {t.tournament_date} • {(t.scheduled_start_time || "").slice(0,5) || "Time TBD"}</option>)}
            </select>
          </label>
        )}

        {audience === "USERS" && (
          <label style={styles.label}>User IDs
            <textarea value={userIds} onChange={(e)=>setUserIds(e.target.value)} placeholder="Paste UUIDs separated by comma or space" style={styles.textarea}/>
          </label>
        )}

        <label style={styles.label}>Title
          <input maxLength={120} value={title} onChange={(e)=>setTitle(e.target.value)} placeholder="Notification title" style={styles.input} aria-describedby="ff-notification-title-count"/><small id="ff-notification-title-count" style={styles.counter}>{title.length}/120</small>
        </label>

        <label style={styles.label}>Message
          <textarea maxLength={1000} value={body} onChange={(e)=>setBody(e.target.value)} placeholder="Write notification message" style={styles.textarea} aria-describedby="ff-notification-body-count"/><small id="ff-notification-body-count" style={styles.counter}>{body.length}/1000</small>
        </label>

        <label style={styles.label}>Deep Link <span style={styles.optional}>(optional)</span>
          <select value={deepLink} onChange={(e)=>setDeepLink(e.target.value)} style={styles.input}>
            <option value="">No deep link</option>
            <option value="/my-tournaments">My Tournaments</option>
            <option value="/room">Room</option>
            <option value="/wallet">Wallet</option>
            <option value="/notifications">Notifications</option>
          </select>
        </label>

        <section className="ff-admin-notification-preview" style={styles.preview} aria-label="Notification preview">
          <div style={styles.previewKicker}>LIVE PREVIEW</div>
          <div style={styles.previewMeta}>{audience === "EVERYONE" ? "All users" : audience === "TOURNAMENT" ? "Tournament participants" : "Selected users"} • {type.replaceAll("_", " ")}</div>
          <strong style={styles.previewTitle}>{title.trim() || "Your notification title"}</strong>
          <p style={styles.previewBody}>{body.trim() || "Your notification message will appear here."}</p>
          {deepLink && <span style={styles.previewLink}>Opens: {deepLink}</span>}
        </section>

        <button type="button" disabled={sending} onClick={sendNotification} style={styles.send}>
          {sending ? "Sending..." : "Send Notification"}
        </button>
      </section>
    </main>
  );
}

const styles={
  page:{minHeight:"100vh",background:"#0b0b0e",color:"#f7f7f8",padding:"20px 18px 40px",maxWidth:"760px",margin:"0 auto"},
  header:{display:"flex",justifyContent:"space-between",alignItems:"center",gap:"12px",marginBottom:"20px"},
  kicker:{color:"#ff7130",fontSize:"10px",fontWeight:"900",letterSpacing:"2px"},
  title:{margin:"5px 0 0",fontSize:"24px"},
  back:{border:"1px solid #5a2a20",borderRadius:"10px",background:"#1b1415",color:"#ff9b4a",padding:"10px 12px",fontWeight:"800"},
  card:{padding:"16px",borderRadius:"18px",background:"#121216",border:"1px solid #29272b"},
  label:{display:"grid",gap:"6px",marginTop:"12px",color:"#aaa4aa",fontSize:"10px",fontWeight:"800"},
  optional:{fontWeight:"600",color:"#666"},
  input:{width:"100%",boxSizing:"border-box",border:"1px solid #3b2c2e",borderRadius:"10px",background:"#0f0e11",color:"#fff",padding:"11px",outline:"none"},
  textarea:{width:"100%",minHeight:"90px",boxSizing:"border-box",resize:"vertical",border:"1px solid #3b2c2e",borderRadius:"10px",background:"#0f0e11",color:"#fff",padding:"11px",outline:"none",fontFamily:"inherit"},
  send:{width:"100%",marginTop:"18px",padding:"12px",border:"none",borderRadius:"11px",background:"linear-gradient(135deg,#ff7a2f,#e94231)",color:"#fff",fontWeight:"900"},
  message:{padding:"12px",marginBottom:"14px",borderRadius:"12px",background:"#171417",border:"1px solid #3b2928",color:"#ffc064",fontSize:"12px"},
  counter:{display:"block",marginTop:"-2px",textAlign:"right",color:"#777985",fontSize:"9px",fontWeight:"600"},
  preview:{marginTop:"18px",padding:"15px",border:"1px solid rgba(255,255,255,.09)",borderRadius:"15px",background:"linear-gradient(145deg,#211719,#121115)"},
  previewKicker:{color:"#ff9b55",fontSize:"9px",fontWeight:"900",letterSpacing:"1.5px"},
  previewMeta:{marginTop:"7px",color:"#9699a7",fontSize:"9px",fontWeight:"800"},
  previewTitle:{display:"block",marginTop:"9px",color:"#f7f7fb",fontSize:"14px",fontWeight:"900",overflowWrap:"anywhere"},
  previewBody:{margin:"6px 0 0",color:"#b9bbc5",fontSize:"11px",lineHeight:1.6,whiteSpace:"pre-wrap",overflowWrap:"anywhere"},
  previewLink:{display:"inline-block",marginTop:"10px",padding:"5px 8px",borderRadius:"8px",background:"rgba(255,138,36,.1)",color:"#ffb16e",fontSize:"9px",fontWeight:"800"}
};