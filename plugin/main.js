/**
 * NeonResize Pro v1.1.0 — Controller Principal do Painel UXP
 */

const uxp = require("uxp");
const shell = uxp.shell;
const os = require("os");

const PLUGIN_VERSION = "1.4.0";
const DEFAULT_API_URL = "https://neonresizepro.vercel.app";

const STORAGE_KEYS = {
  token: "nrp_token",
  apiUrl: "nrp_api_url",
  machineId: "nrp_machine_id",
  lastVersion: "nrp_last_version",
  seenNoticeId: "nrp_seen_notice_id",
  aiProvider: "nrp_ai_provider",
  aiApiKey: "nrp_ai_api_key",
};

const state = {
  token: localStorage.getItem(STORAGE_KEYS.token) || "",
  apiUrl: localStorage.getItem(STORAGE_KEYS.apiUrl) || DEFAULT_API_URL,
  selectedRatio: { label: "1:1", w: 1080, h: 1080 },
  selectedMode: "smart",
  selectedProvider: localStorage.getItem(STORAGE_KEYS.aiProvider) || "openai",
  openInNewTab: true,
  latestRelease: null,
  announcements: [],
  user: null,
};

function getOrCreateMachineId() {
  let id = localStorage.getItem(STORAGE_KEYS.machineId);
  if (!id) {
    const rand = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    const host = (os.hostname && os.hostname()) || "PS-HOST";
    id = `${host}-${rand}`.toUpperCase();
    localStorage.setItem(STORAGE_KEYS.machineId, id);
  }
  return id;
}

function getMachineName() {
  try {
    const host = os.hostname ? os.hostname() : "Computador";
    const plat = os.platform ? os.platform() : "";
    return `${host} (${plat})`.trim();
  } catch {
    return "Computador Photoshop";
  }
}

// DOM Refs
const authView = document.getElementById("authView");
const mainView = document.getElementById("mainView");
const tokenInput = document.getElementById("tokenInput");
const apiUrlInput = document.getElementById("apiUrlInput");
const authError = document.getElementById("authError");
const userAvatar = document.getElementById("userAvatar");
const userName = document.getElementById("userName");
const userEmail = document.getElementById("userEmail");
const btnCheckUpdate = document.getElementById("btnCheckUpdate");
const resizeStatus = document.getElementById("resizeStatus");
const aiApiKey = document.getElementById("aiApiKey");
const aiStatus = document.getElementById("aiStatus");

// Modal Refs
const noticeModal = document.getElementById("noticeModal");
const modalBadge = document.getElementById("modalBadge");
const modalBannerWrap = document.getElementById("modalBannerWrap");
const modalBannerImg = document.getElementById("modalBannerImg");
const modalTitle = document.getElementById("modalTitle");
const modalBody = document.getElementById("modalBody");
const btnModalCta = document.getElementById("btnModalCta");
const btnModalClose = document.getElementById("btnModalClose");
let currentModalCtaUrl = null;

function showModal({ badge, title, body, imageUrl, ctaLabel, ctaUrl }) {
  modalBadge.textContent = badge || "AVISO";
  modalTitle.textContent = title || "NeonResize Pro";
  modalBody.textContent = body || "";
  currentModalCtaUrl = ctaUrl || null;

  if (imageUrl) {
    modalBannerImg.src = imageUrl;
    modalBannerWrap.classList.remove("hidden");
  } else {
    modalBannerImg.src = "";
    modalBannerWrap.classList.add("hidden");
  }

  if (ctaLabel && ctaUrl) {
    btnModalCta.textContent = ctaLabel.includes("↗") ? ctaLabel : `${ctaLabel} ↗`;
    btnModalCta.classList.remove("hidden");
  } else {
    btnModalCta.classList.add("hidden");
  }

  noticeModal.classList.remove("hidden");
}

btnModalClose.addEventListener("click", () => {
  noticeModal.classList.add("hidden");
});

btnModalCta.addEventListener("click", () => {
  if (currentModalCtaUrl) {
    shell.openExternal(currentModalCtaUrl);
  }
});

function showAuthScreen(errorMessage) {
  mainView.classList.add("hidden");
  authView.classList.remove("hidden");
  if (errorMessage) {
    authError.textContent = errorMessage;
    authError.classList.remove("hidden");
  } else {
    authError.classList.add("hidden");
  }
}

function showMainScreen() {
  authView.classList.add("hidden");
  mainView.classList.remove("hidden");
}

function renderUserProfile(user) {
  userName.textContent = user?.full_name || "Designer";
  userEmail.textContent = user?.email || "Licença Ativa";
  if (user?.avatar_url) {
    userAvatar.innerHTML = `<img src="${user.avatar_url}" alt="Avatar" />`;
  } else {
    const initials = (user?.full_name || user?.email || "NR").slice(0, 2).toUpperCase();
    userAvatar.textContent = initials;
  }
}

async function verifyLicense(token, apiUrl, { showNotices = true } = {}) {
  const cleanUrl = (apiUrl || DEFAULT_API_URL).replace(/\/+$/, "");
  const res = await fetch(`${cleanUrl}/api/plugin/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token,
      machineId: getOrCreateMachineId(),
      machineName: getMachineName(),
      pluginVersion: PLUGIN_VERSION,
    }),
  });

  const data = await res.json();

  if (!res.ok || !data.valid) {
    if (
      data.code === "INVALID_TOKEN" ||
      data.code === "LICENSE_SUSPENDED" ||
      data.code === "MACHINE_MISMATCH"
    ) {
      localStorage.removeItem(STORAGE_KEYS.token);
      state.token = "";
    }
    throw new Error(data.error || "Não foi possível validar sua licença.");
  }

  state.token = token;
  state.apiUrl = cleanUrl;
  state.user = data.user;
  state.latestRelease = data.latestRelease;
  state.announcements = data.announcements || [];

  localStorage.setItem(STORAGE_KEYS.token, token);
  localStorage.setItem(STORAGE_KEYS.apiUrl, cleanUrl);

  renderUserProfile(data.user);
  showMainScreen();

  if (data.latestRelease?.hasUpdate) {
    btnCheckUpdate.textContent = `Atualizar v${data.latestRelease.version}`;
    btnCheckUpdate.classList.remove("u-btn-ghost");
    btnCheckUpdate.classList.add("u-btn-alert");
  } else {
    btnCheckUpdate.textContent = "Atualizado ✓";
    btnCheckUpdate.classList.remove("u-btn-alert");
    btnCheckUpdate.classList.add("u-btn-ghost");
  }

  if (showNotices) {
    const lastVer = localStorage.getItem(STORAGE_KEYS.lastVersion);
    if (lastVer && lastVer !== PLUGIN_VERSION && data.latestRelease) {
      showModal({
        badge: `ATUALIZADO v${PLUGIN_VERSION}`,
        title: data.latestRelease.title || "Plugin atualizado com sucesso!",
        body: `O que foi atualizado:\n\n${data.latestRelease.changelog}`,
      });
    }
    localStorage.setItem(STORAGE_KEYS.lastVersion, PLUGIN_VERSION);

    const latestNotice = state.announcements[0];
    const seenId = localStorage.getItem(STORAGE_KEYS.seenNoticeId);
    if (latestNotice && latestNotice.id !== seenId) {
      localStorage.setItem(STORAGE_KEYS.seenNoticeId, latestNotice.id);
      showModal({
        badge: (latestNotice.type || "AVISO").toUpperCase(),
        title: latestNotice.title,
        body: latestNotice.message,
        imageUrl: latestNotice.image_url || null,
        ctaLabel: latestNotice.cta_label,
        ctaUrl: latestNotice.cta_url,
      });
    }
  }
}

// Eventos de Autenticação
document.getElementById("btnActivate").addEventListener("click", async () => {
  const token = tokenInput.value.trim().toUpperCase();
  const apiUrl = apiUrlInput.value.trim() || DEFAULT_API_URL;
  authError.classList.add("hidden");

  if (!token) {
    showAuthScreen("Cole o seu Token antes de ativar.");
    return;
  }

  try {
    await verifyLicense(token, apiUrl, { showNotices: true });
  } catch (err) {
    showAuthScreen(err.message);
  }
});

document.getElementById("btnOpenSite").addEventListener("click", () => {
  const url = (apiUrlInput.value.trim() || state.apiUrl || DEFAULT_API_URL).replace(/\/+$/, "");
  shell.openExternal(`${url}/dashboard`);
});

document.getElementById("btnLogout").addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEYS.token);
  state.token = "";
  tokenInput.value = "";
  showAuthScreen();
});

// Reabrir avisos
document.getElementById("btnOpenNotices").addEventListener("click", () => {
  const latestNotice = state.announcements[0];
  if (latestNotice) {
    showModal({
      badge: (latestNotice.type || "AVISO").toUpperCase(),
      title: latestNotice.title,
      body: latestNotice.message,
      imageUrl: latestNotice.image_url || null,
      ctaLabel: latestNotice.cta_label,
      ctaUrl: latestNotice.cta_url,
    });
  } else {
    showModal({
      badge: "AVISOS",
      title: "Nenhum aviso ativo no momento",
      body: "Quando o administrador publicar novidades, promoções ou atualizações, elas aparecerão aqui.",
    });
  }
});

// Modo Compacto
document.getElementById("btnPinCompact").addEventListener("click", () => {
  document.body.classList.toggle("compact");
});

// Verificar Atualização
btnCheckUpdate.addEventListener("click", async () => {
  try {
    await verifyLicense(state.token, state.apiUrl, { showNotices: false });
    if (state.latestRelease?.hasUpdate) {
      showModal({
        badge: `NOVA VERSÃO v${state.latestRelease.version}`,
        title: state.latestRelease.title,
        body: `${state.latestRelease.changelog}\n\nClique abaixo para baixar o novo .ccx e instalar com 2 cliques.`,
        ctaLabel: `BAIXAR v${state.latestRelease.version} ↗`,
        ctaUrl: state.latestRelease.download_url,
      });
    } else {
      showModal({
        badge: "ATUALIZADO",
        title: `Você já está na última versão (v${PLUGIN_VERSION})`,
        body: state.latestRelease?.changelog || "Seu NeonResize Pro está atualizado.",
        ctaLabel: "ABRIR MEU PAINEL ↗",
        ctaUrl: `${state.apiUrl}/dashboard`,
      });
    }
  } catch (err) {
    showAuthScreen(err.message);
  }
});

// Abas
const tabResize = document.getElementById("tabResize");
const tabAI = document.getElementById("tabAI");
const panelResize = document.getElementById("panelResize");
const panelAI = document.getElementById("panelAI");

tabResize.addEventListener("click", () => {
  tabResize.classList.add("active");
  tabAI.classList.remove("active");
  panelResize.classList.remove("hidden");
  panelAI.classList.add("hidden");
});

tabAI.addEventListener("click", () => {
  tabAI.classList.add("active");
  tabResize.classList.remove("active");
  panelAI.classList.remove("hidden");
  panelResize.classList.add("hidden");
});

// Seleção de proporção
document.querySelectorAll(".ratio-card").forEach((card) => {
  card.addEventListener("click", () => {
    document.querySelectorAll(".ratio-card").forEach((c) => c.classList.remove("selected"));
    card.classList.add("selected");
    state.selectedRatio = {
      label: card.dataset.ratio,
      w: Number(card.dataset.w),
      h: Number(card.dataset.h),
    };
  });
});

// Seleção de modo de adaptação
document.querySelectorAll(".mode-pill[data-mode]").forEach((pill) => {
  pill.addEventListener("click", () => {
    document.querySelectorAll(".mode-pill[data-mode]").forEach((p) => p.classList.remove("selected"));
    pill.classList.add("selected");
    state.selectedMode = pill.dataset.mode;
  });
});

// Seleção de provedor de IA
document.querySelectorAll(".mode-pill[data-provider]").forEach((pill) => {
  pill.addEventListener("click", () => {
    document
      .querySelectorAll(".mode-pill[data-provider]")
      .forEach((p) => p.classList.remove("selected"));
    pill.classList.add("selected");
    state.selectedProvider = pill.dataset.provider;
  });
});

// Toggle Nova Aba
const toggleNewTabPill = document.getElementById("toggleNewTabPill");
document.getElementById("toggleNewTab").addEventListener("click", () => {
  state.openInNewTab = !state.openInNewTab;
  toggleNewTabPill.classList.toggle("on", state.openInNewTab);
});

// Botão Redimensionar
document.getElementById("btnResizeNow").addEventListener("click", async () => {
  resizeStatus.classList.remove("hidden", "status-error");
  resizeStatus.textContent = "Validando licença...";

  try {
    await verifyLicense(state.token, state.apiUrl, { showNotices: false });

    const result = await window.NeonPSEngine.resizeActiveDocument({
      ratioLabel: state.selectedRatio.label,
      targetWidth: state.selectedRatio.w,
      targetHeight: state.selectedRatio.h,
      openInNewTab: state.openInNewTab,
      layoutMode: state.selectedMode,
      aiConfig: {
        provider: state.selectedProvider,
        apiKey: localStorage.getItem(STORAGE_KEYS.aiApiKey) || "",
      },
      onProgress: (msg) => {
        resizeStatus.textContent = msg;
      },
    });

    resizeStatus.textContent = `✓ Pronto! ${result.ratioLabel} (${result.targetWidth}×${result.targetHeight}px) — ${result.layersCount} elemento(s) reposicionados, escala ${result.scalePercent}%. Tudo continua editável.${result.skipped ? `\n${result.skipped} camada(s) especial(is) mantida(s) sem alteração.` : ""}`;
  } catch (err) {
    resizeStatus.classList.add("status-error");
    const detail = (err && (err.message || err.toString())) || "Erro desconhecido ao redimensionar.";
    resizeStatus.textContent = `Erro ao redimensionar: ${detail}`;
  }
});

// Salvar IA
document.getElementById("btnSaveAI").addEventListener("click", () => {
  localStorage.setItem(STORAGE_KEYS.aiProvider, state.selectedProvider);
  localStorage.setItem(STORAGE_KEYS.aiApiKey, aiApiKey.value.trim());
  aiStatus.classList.remove("hidden");
  aiStatus.textContent = `✓ IA (${state.selectedProvider.toUpperCase()}) salva localmente.`;
});

// Inicialização
(async function init() {
  document.getElementById("versionBadge").textContent = `v${PLUGIN_VERSION}`;
  apiUrlInput.value = state.apiUrl;
  aiApiKey.value = localStorage.getItem(STORAGE_KEYS.aiApiKey) || "";

  document.querySelectorAll(".mode-pill[data-provider]").forEach((p) => {
    p.classList.toggle("selected", p.dataset.provider === state.selectedProvider);
  });

  if (!state.token) {
    showAuthScreen();
    return;
  }

  try {
    await verifyLicense(state.token, state.apiUrl, { showNotices: true });
  } catch (err) {
    showAuthScreen(err.message);
  }
})();
