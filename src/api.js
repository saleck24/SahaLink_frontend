const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";

export function getToken() {
  return sessionStorage.getItem("access_token");
}

export function setTokens(access, refresh) {
  sessionStorage.setItem("access_token", access);
  if (refresh) sessionStorage.setItem("refresh_token", refresh);
}

export function clearTokens() {
  sessionStorage.removeItem("access_token");
  sessionStorage.removeItem("refresh_token");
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
    const refresh = sessionStorage.getItem("refresh_token");
    if (refresh) {
      const refRes = await fetch(`${API_BASE}/auth/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      if (refRes.ok) {
        const refData = await refRes.json();
        setTokens(refData.access, refData.refresh);
        headers["Authorization"] = `Bearer ${refData.access}`;
        res = await fetch(`${API_BASE}${path}`, { ...options, headers });
      } else {
        clearTokens();
        window.location.reload();
        throw new Error("Session expirée, veuillez vous reconnecter.");
      }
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
  const token = getToken();
  const res = await fetch(`${API_BASE}/consultations/${consultationId}/ordonnance.pdf`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Impossible de télécharger l'ordonnance.");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ordonnance_${consultationId}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}
