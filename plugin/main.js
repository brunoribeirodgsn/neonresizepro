/**
 * NeonResize Pro — Controller Principal do Painel UXP
 * - Autenticação por Token (1 máquina por licença)
 * - Bloqueio automático quando o Token é resetado no site/admin
 * - Exibição de avisos do Admin e Changelog ao atualizar
 * - Botão de atualização e modo compacto/fixado
 */

const uxp = require("uxp");
const shell = uxp.shell;
const os = require("os");

const PLUGIN_VERSION = "1.0.0";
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
  apiUrl: localStorage.getItem(STORAGE_KEYS.apiUrl) || "https://neonresizepro.vercel.app",
  selectedRatio: { label: "1:1", w: 1080, h: 1080 },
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
const aiProvider = document.getElementById("aiProvider");
const aiApiKey = document.getElementById("aiApiKey");
const aiStatus = document.getElementById("aiStatus");

// Modal Refs
const noticeModal = document.getElementById("noticeModal");
const modalBadge = document.getElementById("modalBadge");
const modalTitle = document.getElementById("modalTitle");
const modalBody = document.getElementById("modalBody");
const btnModalCta = document.getElementById("btnModalCta");
const btnModalClose = document.getElementById("btnModalClose");
let currentModalCtaUrl = null;

function showModal({ badge, title, body, ctaLabel, ctaUrl }) {
  modalBadge.textContent = badge || "AVISO OFICIAL";
  modalTitle.textContent = title || "NeonResize Pro";
  modalBody.textContent = body || "";
  currentModalCtaUrl = ctaUrl || null;

  if (ctaLabel && ctaUrl) {
    btnModalCta.textContent = ctaLabel;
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
  const cleanUrl = apiUrl.replace(/\/+$/, "");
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
    // Se o token foi resetado ou suspenso, bloqueia imediatamente até inserir o novo
    if (data.code === "INVALID_TOKEN" || data.code === "LICENSE_SUSPENDED" || data.code === "MACHINE_MISMATCH") {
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

  // Botão de atualização
  if (data.latestRelease?.hasUpdate) {
    btnCheckUpdate.textContent = `Atualizar (v${data.latestRelease.version})`;
    btnCheckUpdate.classList.add("btn-update-alert");
  } else {
    btnCheckUpdate.textContent = "Atualizado ✓";
    btnCheckUpdate.classList.remove("btn-update-alert");
  }

  if (showNotices) {
    // 1. Se acabou de atualizar de versão, mostra log do que foi atualizado
    const lastVer = localStorage.getItem(STORAGE_KEYS.lastVersion);
    if (lastVer && lastVer !== PLUGIN_VERSION && data.latestRelease) {
      showModal({
        badge: `ATUALIZADO PARA v${PLUGIN_VERSION}`,
        title: data.latestRelease.title || "Plugin atualizado com sucesso!",
        body: `O que foi atualizado:\n\n${data.latestRelease.changelog}`,
      });
    }
    localStorage.setItem(STORAGE_KEYS.lastVersion, PLUGIN_VERSION);

    // 2. Se houver aviso novo do Admin, exibe ao abrir
    const latestNotice = state.announcements[0];
    const seenId = localStorage.getItem(STORAGE_KEYS.seenNoticeId);
    if (latestNotice && latestNotice.id !== seenId) {
      localStorage.setItem(STORAGE_KEYS.seenNoticeId, latestNotice.id);
      showModal({
        badge: (latestNotice.type || "AVISO").toUpperCase(),
        title: latestNotice.title,
        body: latestNotice.message,
        ctaLabel: latestNotice.cta_label,
        ctaUrl: latestNotice.cta_url,
      });
    }
  }
}

// Eventos de Autenticação
document.getElementById("btnActivate").addEventListener("click", async () => {
  const token = tokenInput.value.trim().toUpperCase();
  const apiUrl = apiUrlInput.value.trim() || "https://neonresizepro.vercel.app";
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
  const url = (apiUrlInput.value.trim() || state.apiUrl || "https://neonresizepro.vercel.app").replace(/\/+$/, "");
  shell.openExternal(`${url}/dashboard`);
});

document.getElementById("btnLogout").addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEYS.token);
  state.token = "";
  tokenInput.value = "";
  showAuthScreen();
});

// Botão Fixar / Modo Compacto
document.getElementById("btnPinCompact").addEventListener("click", () => {
  document.body.classList.toggle("compact");
});

// Botão Atualizar
btnCheckUpdate.addEventListener("click", async () => {
  try {
    await verifyLicense(state.token, state.apiUrl, { showNotices: false });
    if (state.latestRelease?.hasUpdate) {
      showModal({
        badge: `NOVA VERSÃO v${state.latestRelease.version}`,
        title: state.latestRelease.title,
        body: `${state.latestRelease.changelog}\n\nClique abaixo para baixar o instalador .ccx e atualizar com 2 cliques.`,
        ctaLabel: `Baixar e Atualizar para v${state.latestRelease.version}`,
        ctaUrl: state.latestRelease.download_url,
      });
    } else {
      showModal({
        badge: "TUDO ATUALIZADO",
        title: `Você já está na última versão (v${PLUGIN_VERSION})`,
        body: state.latestRelease?.changelog || "Nenhuma atualização pendente no momento.",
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
document.querySelectorAll(".ratio-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".ratio-btn").forEach((b) => b.classList.remove("selected"));
    btn.classList.add("selected");
    state.selectedRatio = {
      label: btn.dataset.ratio,
      w: Number(btn.dataset.w),
      h: Number(btn.dataset.h),
    };
  });
});

// Botão Redimensionar
document.getElementById("btnResizeNow").addEventListener("click", async () => {
  resizeStatus.classList.remove("hidden", "status-error");
  resizeStatus.textContent = "Validando licença...";

  try {
    // Revalida o token antes de executar (garante bloqueio imediato se foi resetado)
    await verifyLicense(state.token, state.apiUrl, { showNotices: false });

    const layoutMode = document.getElementById("layoutMode").value;
    const openInNewTab = document.getElementById("chkNewTab").checked;

    const result = await window.NeonPSEngine.resizeActiveDocument({
      ratioLabel: state.selectedRatio.label,
      targetWidth: state.selectedRatio.w,
      targetHeight: state.selectedRatio.h,
      openInNewTab,
      layoutMode,
      aiConfig: {
        provider: localStorage.getItem(STORAGE_KEYS.aiProvider) || "openai",
        apiKey: localStorage.getItem(STORAGE_KEYS.aiApiKey) || "",
      },
      onProgress: (msg) => {
        resizeStatus.textContent = msg;
      },
    });

    resizeStatus.textContent = `✓ Pronto! Formato ${result.ratioLabel} (${result.targetWidth}×${result.targetHeight}px) criado com ${result.layersCount} camada(s) 100% editáveis.`;
  } catch (err) {
    resizeStatus.classList.add("status-error");
    resizeStatus.textContent = err.message || "Erro ao redimensionar documento.";
  }
});

// Salvar configuração de IA (BYOK)
document.getElementById("btnSaveAI").addEventListener("click", () => {
  localStorage.setItem(STORAGE_KEYS.aiProvider, aiProvider.value);
  localStorage.setItem(STORAGE_KEYS.aiApiKey, aiApiKey.value.trim());
  aiStatus.classList.remove("hidden");
  aiStatus.textContent = "✓ Configuração de IA salva localmente nesta máquina.";
});

// Inicialização ao abrir o painel
(async function init() {
  document.getElementById("versionBadge").textContent = `v${PLUGIN_VERSION}`;
  apiUrlInput.value = state.apiUrl;
  aiProvider.value = localStorage.getItem(STORAGE_KEYS.aiProvider) || "openai";
  aiApiKey.value = localStorage.getItem(STORAGE_KEYS.aiApiKey) || "";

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
