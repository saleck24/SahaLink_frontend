import { useEffect, useState } from "react";
import { apiFetch, clearTokens, downloadAnalysisFile, downloadOrdonnancePDF, getRefreshToken, getToken, setTokens } from "./api";
import "./index.css";

export default function App() {
  const [user, setUser] = useState(null);
  const [tab, setTab] = useState("overview");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [totpRequired, setTotpRequired] = useState(false);
  const [totpSetup, setTotpSetup] = useState(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const [patients, setPatients] = useState([]);
  const [medecins, setMedecins] = useState([]);
  const [rdvs, setRdvs] = useState([]);
  const [consultations, setConsultations] = useState([]);
  const [analyses, setAnalyses] = useState([]);
  const [selectedAnalysis, setSelectedAnalysis] = useState(null);
  const [accessLogs, setAccessLogs] = useState([]);

  const [rdvForm, setRdvForm] = useState({ patient: "", medecin: "", site: "nouakchott", date_heure: "", motif: "" });
  const [consultForm, setConsultForm] = useState({ patient: "", diagnostic: "", ordonnance_texte: "" });
  const [analyseForm, setAnalyseForm] = useState({ patient: "", titre: "", resultat: "", fichier: null });

  useEffect(() => {
    if (getToken()) loadProfileAndData();
  }, []);

  useEffect(() => {
    if (!user) return;
    if (tab === "consultations" && user.role !== "secretaire") loadConsultations();
    if (tab === "analyses" && user.role !== "secretaire") loadAnalyses();
    if (tab !== "analyses") setSelectedAnalysis(null);
  }, [tab, user]);

  async function loadProfileAndData() {
    try {
      const me = await apiFetch("/auth/me/");
      setUser(me);
      const [pList, mList, rList] = await Promise.all([
        apiFetch("/patients/"),
        apiFetch("/medecins/"),
        apiFetch("/rendez-vous/"),
      ]);
      setPatients(pList);
      setMedecins(mList);
      setRdvs(rList);
      if (me.role === "admin") {
        setAccessLogs(await apiFetch("/access-logs/"));
      }
    } catch {
      clearTokens();
      clearTotpState();
      setUser(null);
    }
  }

  function clearTotpState() {
    setTotpSetup(null);
    setVerifyCode("");
    setRecoveryCodes([]);
    setRecoveryCode("");
    setTotpCode("");
    setTotpRequired(false);
  }

  async function loadConsultations() {
    setError("");
    try {
      setConsultations(await apiFetch("/consultations/"));
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadAnalyses() {
    setError("");
    try {
      setAnalyses(await apiFetch("/analyses/"));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleConsultAnalysis(analysisId) {
    setError("");
    try {
      setSelectedAnalysis(await apiFetch(`/analyses/${analysisId}/`));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    try {
      const res = await apiFetch("/auth/login/", {
        method: "POST",
        body: JSON.stringify({ username, password, totp_code: totpCode, recovery_code: recoveryCode }),
      });
      clearTotpState();
      setTab("overview");
      setConsultations([]);
      setAnalyses([]);
      setSelectedAnalysis(null);
      setTokens(res.access, res.refresh);
      if (res.totp_setup_required) {
        setUser(res.user);
        setInfo("Activation TOTP requise avant toute consultation des dossiers médicaux.");
        return;
      }
      await loadProfileAndData();
    } catch (err) {
      if (err.data?.totp_required) setTotpRequired(true);
      setError(err.message);
    }
  }

  async function handleSetupTOTP() {
    setError("");
    try {
      const data = await apiFetch("/auth/totp/setup/", { method: "POST" });
      setTotpSetup(data);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleVerifyTOTP(e) {
    e.preventDefault();
    setError("");
    try {
      const data = await apiFetch("/auth/totp/verify/", { method: "POST", body: JSON.stringify({ code: verifyCode }) });
      setInfo("Authentification à deux facteurs (TOTP) activée.");
      setRecoveryCodes(data.recovery_codes || []);
      setVerifyCode("");
      await loadProfileAndData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateRdv(e) {
    e.preventDefault();
    setError("");
    try {
      const payload = { ...rdvForm };
      if (user.role === "patient" && patients[0]) payload.patient = patients[0].id;
      await apiFetch("/rendez-vous/", { method: "POST", body: JSON.stringify(payload) });
      setInfo("Rendez-vous enregistré avec succès.");
      setRdvForm({ patient: "", medecin: "", site: "nouakchott", date_heure: "", motif: "" });
      await loadProfileAndData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateConsultation(e) {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/consultations/", { method: "POST", body: JSON.stringify(consultForm) });
      setInfo("Consultation enregistrée.");
      setConsultForm({ patient: "", diagnostic: "", ordonnance_texte: "" });
      await loadConsultations();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateAnalyse(e) {
    e.preventDefault();
    setError("");
    try {
      const fd = new FormData();
      fd.append("patient", analyseForm.patient);
      fd.append("titre", analyseForm.titre);
      fd.append("resultat", analyseForm.resultat);
      if (analyseForm.fichier) fd.append("fichier", analyseForm.fichier);
      await apiFetch("/analyses/", { method: "POST", body: fd });
      setInfo("Résultat d'analyse déposé.");
      setAnalyseForm({ patient: "", titre: "", resultat: "", fichier: null });
      await loadAnalyses();
    } catch (err) {
      setError(err.message);
    }
  }

  async function logout() {
    const refreshToken = getRefreshToken();
    try {
      if (refreshToken) {
        await apiFetch("/auth/logout/", {
          method: "POST",
          body: JSON.stringify({ refresh: refreshToken }),
        });
      }
    } finally {
      clearTokens();
      setUser(null);
      setTab("overview");
      setConsultations([]);
      setAnalyses([]);
      setSelectedAnalysis(null);
      clearTotpState();
      setInfo("");
      setError("");
    }
  }

  if (!user) {
    return (
      <div className="login-page">
        <div className="login-hero">
          <div style={{ fontSize: "0.95rem", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#7dd3fc", marginBottom: "10px" }}>
            Cliniques de Nouakchott &amp; Rosso
          </div>
          <h1>SahaLink</h1>
          <p>
            Votre espace santé connecté entre Nouakchott et Rosso. Prenez rendez-vous en ligne,
            retrouvez vos ordonnances et suivez vos résultats d&apos;analyses en toute confidentialité.
          </p>
          <div className="hero-badges">
            <span className="hero-badge">Rendez-vous en ligne</span>
            <span className="hero-badge">Suivi médical continu</span>
            <span className="hero-badge">Ordonnances &amp; Analyses</span>
          </div>
        </div>
        <div className="login-form-wrap">
          <div className="login-card">
            <h2>Connexion</h2>
            <p className="subtitle">Accédez à votre espace santé sécurisé</p>
            {error && <div className="alert error">{error}</div>}
            <form onSubmit={handleLogin} className="form-stack">
              <div>
                <label>Nom d&apos;utilisateur</label>
                <input value={username} onChange={(e) => setUsername(e.target.value)} required />
              </div>
              <div>
                <label>Mot de passe</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              {totpRequired && (
                <div>
                  <label>Code TOTP (2FA Médecin)</label>
                  <input value={totpCode} onChange={(e) => setTotpCode(e.target.value)} placeholder="Code à 6 chiffres" />
                  <label>Code de récupération (optionnel)</label>
                  <input value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} placeholder="SL-XXXXXXXXXX" />
                </div>
              )}
              <button type="submit" className="btn">Se connecter</button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          SahaLink · Nouakchott &amp; Rosso
        </div>
        <div className="user-pill">
          <span className="role-badge">{user.role}</span>
          <span>{user.first_name ? `${user.first_name} ${user.last_name}` : user.username} ({user.site})</span>
          {user.role === "medecin" && !user.totp_enabled && (
            <button onClick={handleSetupTOTP} className="btn btn-outline">Activer 2FA</button>
          )}
          <button onClick={logout} className="btn btn-danger">Déconnexion</button>
        </div>
      </header>

      <div className="main-layout">
        <aside className="sidebar">
          <button className={`nav-btn ${tab === "overview" ? "active" : ""}`} onClick={() => setTab("overview")}>
            Tableau de bord
          </button>
          <button className={`nav-btn ${tab === "rdv" ? "active" : ""}`} onClick={() => setTab("rdv")}>
            Rendez-vous ({rdvs.length})
          </button>
          {user.role !== "secretaire" && (
            <>
              <button className={`nav-btn ${tab === "consultations" ? "active" : ""}`} onClick={() => setTab("consultations")}>
                Consultations ({consultations.length})
              </button>
              <button className={`nav-btn ${tab === "analyses" ? "active" : ""}`} onClick={() => setTab("analyses")}>
                Analyses ({analyses.length})
              </button>
            </>
          )}
          {user.role === "admin" && (
            <button className={`nav-btn ${tab === "logs" ? "active" : ""}`} onClick={() => setTab("logs")}>
              Journal d&apos;accès ({accessLogs.length})
            </button>
          )}
        </aside>

        <main className="content">
          {error && <div className="alert error">{error}</div>}
          {info && <div className="alert info">{info}</div>}

          {totpSetup && user.role === "medecin" && !user.totp_enabled && (
            <div className="card">
              <h3>Activation de l&apos;authentification à deux facteurs (TOTP)</h3>
              <p>Scannez ce QR code avec votre application d&apos;authentification :</p>
              <img src={`data:image/png;base64,${totpSetup.qr_code_base64}`} alt="QR Code TOTP" style={{ width: 170, marginBottom: 12 }} />
              <form onSubmit={handleVerifyTOTP} className="form-grid">
                <input value={verifyCode} onChange={(e) => setVerifyCode(e.target.value)} placeholder="Code à 6 chiffres" required />
                <button type="submit" className="btn">Valider et activer</button>
              </form>
            </div>
          )}
          {user.role === "medecin" && recoveryCodes.length > 0 && (
            <div className="card">
              <h4>Codes de récupération — conservez-les en sécurité</h4>
              <ul>
                {recoveryCodes.map((code) => <li key={code}><code>{code}</code></li>)}
              </ul>
            </div>
          )}

          {tab === "overview" && (
            <>
              <div className="stats-grid">
                <div className="stat-card">
                  <div className="stat-label">Rendez-vous</div>
                  <div className="stat-value">{rdvs.length}</div>
                </div>
                {user.role !== "secretaire" && (
                  <>
                    <div className="stat-card">
                      <div className="stat-label">Consultations</div>
                      <div className="stat-value">{consultations.length}</div>
                    </div>
                    <div className="stat-card">
                      <div className="stat-label">Résultats d&apos;analyses</div>
                      <div className="stat-value">{analyses.length}</div>
                    </div>
                  </>
                )}
                <div className="stat-card">
                  <div className="stat-label">Site de rattachement</div>
                  <div className="stat-value" style={{ fontSize: "1.3rem", textTransform: "capitalize" }}>{user.site}</div>
                </div>
              </div>
              <div className="card">
                <h3>Prochains rendez-vous</h3>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Patient</th><th>Médecin</th><th>Site</th><th>Date</th><th>Statut</th></tr>
                    </thead>
                    <tbody>
                      {rdvs.slice(0, 5).map((r) => (
                        <tr key={r.id}>
                          <td>{r.patient_nom}</td>
                          <td>Dr. {r.medecin_nom}</td>
                          <td>{r.site}</td>
                          <td>{new Date(r.date_heure).toLocaleString()}</td>
                          <td><span className="status-pill">{r.statut}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === "rdv" && (
            <>
              {(user.role === "patient" || user.role === "secretaire") && (
                <div className="card">
                  <h3>Prendre un rendez-vous</h3>
                  <form onSubmit={handleCreateRdv} className="form-grid">
                    {user.role === "secretaire" && (
                      <select value={rdvForm.patient} onChange={(e) => setRdvForm({ ...rdvForm, patient: e.target.value })} required>
                        <option value="">-- Patient --</option>
                        {patients.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                      </select>
                    )}
                    <select value={rdvForm.medecin} onChange={(e) => setRdvForm({ ...rdvForm, medecin: e.target.value })} required>
                      <option value="">-- Médecin --</option>
                      {medecins.map((m) => <option key={m.id} value={m.id}>Dr. {m.first_name} {m.last_name} ({m.site})</option>)}
                    </select>
                    <select value={rdvForm.site} onChange={(e) => setRdvForm({ ...rdvForm, site: e.target.value })}>
                      <option value="nouakchott">Clinique de Nouakchott</option>
                      <option value="rosso">Antenne de Rosso</option>
                    </select>
                    <input type="datetime-local" value={rdvForm.date_heure} onChange={(e) => setRdvForm({ ...rdvForm, date_heure: e.target.value })} required />
                    <input placeholder="Motif du rendez-vous" value={rdvForm.motif} onChange={(e) => setRdvForm({ ...rdvForm, motif: e.target.value })} required />
                    <button type="submit" className="btn">Confirmer le rendez-vous</button>
                  </form>
                </div>
              )}
              <div className="card">
                <h3>Liste des rendez-vous</h3>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Patient</th><th>Médecin</th><th>Site</th><th>Motif</th><th>Date</th><th>Statut</th></tr>
                    </thead>
                    <tbody>
                      {rdvs.map((r) => (
                        <tr key={r.id}>
                          <td>{r.patient_nom}</td>
                          <td>Dr. {r.medecin_nom}</td>
                          <td>{r.site}</td>
                          <td>{r.motif}</td>
                          <td>{new Date(r.date_heure).toLocaleString()}</td>
                          <td><span className="status-pill">{r.statut}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === "consultations" && user.role !== "secretaire" && (
            <>
              {user.role === "medecin" && (
                <div className="card">
                  <h3>Nouvelle consultation</h3>
                  <form onSubmit={handleCreateConsultation} className="form-stack">
                    <select value={consultForm.patient} onChange={(e) => setConsultForm({ ...consultForm, patient: e.target.value })} required>
                      <option value="">-- Choisir un patient --</option>
                      {patients.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                    </select>
                    <textarea rows={3} placeholder="Diagnostic" value={consultForm.diagnostic} onChange={(e) => setConsultForm({ ...consultForm, diagnostic: e.target.value })} required />
                    <textarea rows={3} placeholder="Ordonnance" value={consultForm.ordonnance_texte} onChange={(e) => setConsultForm({ ...consultForm, ordonnance_texte: e.target.value })} />
                    <button type="submit" className="btn">Enregistrer la consultation</button>
                  </form>
                </div>
              )}
              <div className="card">
                <h3>Consultations &amp; Ordonnances</h3>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Patient</th><th>Médecin</th><th>Date</th><th>Diagnostic</th><th>Ordonnance</th></tr>
                    </thead>
                    <tbody>
                      {consultations.map((c) => (
                        <tr key={c.id}>
                          <td>{c.patient_nom}</td>
                          <td>Dr. {c.medecin_nom}</td>
                          <td>{new Date(c.date_consultation).toLocaleDateString()}</td>
                          <td>{c.diagnostic}</td>
                          <td>
                            <button onClick={() => downloadOrdonnancePDF(c.id)} className="btn btn-secondary">
                              Télécharger PDF
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === "analyses" && user.role !== "secretaire" && (
            <>
              {user.role === "medecin" && (
                <div className="card">
                  <h3>Déposer un résultat d&apos;analyse</h3>
                  <form onSubmit={handleCreateAnalyse} className="form-stack">
                    <select value={analyseForm.patient} onChange={(e) => setAnalyseForm({ ...analyseForm, patient: e.target.value })} required>
                      <option value="">-- Choisir un patient --</option>
                      {patients.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                    </select>
                    <input placeholder="Titre de l'analyse" value={analyseForm.titre} onChange={(e) => setAnalyseForm({ ...analyseForm, titre: e.target.value })} required />
                    <textarea rows={3} placeholder="Résultat de l'analyse" value={analyseForm.resultat} onChange={(e) => setAnalyseForm({ ...analyseForm, resultat: e.target.value })} required />
                    <input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => setAnalyseForm({ ...analyseForm, fichier: e.target.files[0] })} />
                    <button type="submit" className="btn">Déposer le résultat</button>
                  </form>
                </div>
              )}
              <div className="card">
                <h3>Résultats d&apos;analyses</h3>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Titre</th><th>Patient</th><th>Résultat</th><th>Date</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                      {analyses.map((a) => (
                        <tr key={a.id}>
                          <td><strong>{a.titre}</strong></td>
                          <td>{a.patient_nom}</td>
                          <td>{a.resultat}</td>
                          <td>{new Date(a.cree_le).toLocaleDateString()}</td>
                          <td>
                            <button onClick={() => handleConsultAnalysis(a.id)} className="btn btn-secondary">
                              Consulter
                            </button>
                            {a.fichier && (
                              <button onClick={() => downloadAnalysisFile(a.id).catch((err) => setError(err.message))} className="btn btn-secondary">
                                Télécharger fichier
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              {selectedAnalysis && (
                <div className="card">
                  <h3>Analyse consultée — {selectedAnalysis.titre}</h3>
                  <p><strong>Patient :</strong> {selectedAnalysis.patient_nom}</p>
                  <p><strong>Date :</strong> {new Date(selectedAnalysis.cree_le).toLocaleString()}</p>
                  <p><strong>Résultat :</strong> {selectedAnalysis.resultat}</p>
                  {selectedAnalysis.fichier && (
                    <button onClick={() => downloadAnalysisFile(selectedAnalysis.id).catch((err) => setError(err.message))} className="btn btn-secondary">
                      Télécharger fichier
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {tab === "logs" && user.role === "admin" && (
            <div className="card">
              <h3>Journal d&apos;accès immuable</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Horodatage</th><th>Utilisateur</th><th>Rôle</th><th>Action</th><th>IP</th></tr>
                  </thead>
                  <tbody>
                    {accessLogs.slice(0, 30).map((l) => (
                      <tr key={l.id}>
                        <td>{new Date(l.horodatage).toLocaleString()}</td>
                        <td>{l.utilisateur_username}</td>
                        <td><span className="role-badge">{l.role}</span></td>
                        <td>{l.action}</td>
                        <td>{l.ip_address}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
