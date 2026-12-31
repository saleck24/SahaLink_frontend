const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";
let accessToken = null;
let refreshToken = null;

export function getToken() {
  return accessToken;
}

export function getRefreshToken() {
  return refreshToken;
}

export function setTokens(access, refresh) {
  accessToken = access;
  if (refresh) refreshToken = refresh;
}

export function clearTokens() {
  accessToken = null;
  refreshToken = null;
}

async function refreshAccessToken() {
  const refresh = getRefreshToken();
  if (!refresh) return false;
  const refRes = await fetch(`${API_BASE}/auth/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!refRes.ok) {
    clearTokens();
    window.location.reload();
    throw new Error("Session expirée, veuillez vous reconnecter.");
  }
  const refData = await refRes.json();
  setTokens(refData.access, refData.refresh);
  return true;
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  let res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 401 && path !== "/auth/login/" && path !== "/auth/refresh/") {
    if (await refreshAccessToken()) {
      headers["Authorization"] = `Bearer ${getToken()}`;
      res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    }
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.detail || "Erreur serveur");
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function downloadOrdonnancePDF(consultationId) {
  let token = getToken();
  let res = await fetch(`${API_BASE}/consultations/${consultationId}/ordonnance.pdf`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401 && await refreshAccessToken()) {
    token = getToken();
    res = await fetch(`${API_BASE}/consultations/${consultationId}/ordonnance.pdf`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  }
  if (!res.ok) throw new Error("Impossible de télécharger l'ordonnance.");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ordonnance_${consultationId}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadAnalysisFile(analysisId) {
  let token = getToken();
  let res = await fetch(`${API_BASE}/analyses/${analysisId}/fichier`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401 && await refreshAccessToken()) {
    token = getToken();
    res = await fetch(`${API_BASE}/analyses/${analysisId}/fichier`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  }
  if (!res.ok) throw new Error("Impossible de télécharger le fichier d'analyse.");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const disposition = res.headers.get("Content-Disposition") || "";
  const filenameMatch = disposition.match(/filename="?([^";]+)"?/i);
  a.href = url;
  a.download = filenameMatch ? filenameMatch[1] : `analyse_${analysisId}`;
  a.click();
  URL.revokeObjectURL(url);
}
