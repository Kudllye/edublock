// service-worker.js (con redirección a blocked.html, límite premium, admin master)
const BLOCK_RULE_PREFIX = 1000;
const MAX_RULES = 1000;

// Cambia esta clave por la master key real antes de distribuir
// Puedes modificar "ADMIN123!" por la contraseña maestra deseada.
const ADMIN_MASTER_PASSWORD = "ADMIN123!";

async function sha256(text) {
  const enc = new TextEncoder();
  const data = enc.encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

async function ensureAdminHash() {
  const { adminMasterHash } = await chrome.storage.local.get(['adminMasterHash']);
  if (!adminMasterHash) {
    const h = await sha256(ADMIN_MASTER_PASSWORD);
    await chrome.storage.local.set({ adminMasterHash: h });
    console.log("adminMasterHash inicializado desde código.");
  }
}

async function getSettings() {
  return new Promise(resolve => {
    chrome.storage.local.get({
      blockedSites: ["facebook.com", "twitter.com"],
      passwordHash: "",
      adminMasterHash: "",
      unlockExpiry: 0,
      isPremium: false
    }, resolve);
  });
}

async function isUnlocked() {
  const { unlockExpiry } = await getSettings();
  return Date.now() < (unlockExpiry || 0);
}

async function updateRules() {
  const { blockedSites, isPremium } = await getSettings();
  const unlocked = await isUnlocked();

  // limpiar reglas previas
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const existingIds = existing
    .map(r => r.id)
    .filter(i => i >= BLOCK_RULE_PREFIX && i < BLOCK_RULE_PREFIX + MAX_RULES);

  if (unlocked) {
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: existingIds
    });
    console.log("Sitios desbloqueados temporalmente.");
    return;
  }

  // Aplicar límite si no es premium
  let sitesToBlock = blockedSites || [];
  if (!isPremium && sitesToBlock.length > 5) {
    sitesToBlock = sitesToBlock.slice(0,5);
    console.log("Modo básico: aplicando sólo las primeras 5 entradas.");
  }

  const redirectUrl = chrome.runtime.getURL("blocked.html");
  const rules = [];
  let id = BLOCK_RULE_PREFIX;

  sitesToBlock.forEach(domain => {
    rules.push({
      id: id++,
      priority: 1,
      action: {
        type: "redirect",
        redirect: { url: redirectUrl }
      },
      condition: {
        urlFilter: `||${domain}^`,
        resourceTypes: ["main_frame"]
      }
    });
  });

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existingIds,
    addRules: rules
  });

  console.log("Reglas de redirección actualizadas:", sitesToBlock);
}

chrome.runtime.onInstalled.addListener(async () => {
  await ensureAdminHash();
  await updateRules();
  console.log("Site Locker instalado/actualizado");
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") updateRules();
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (msg.type === 'setUnlock') {
      const expiry = Date.now() + Math.max(0, msg.durationSeconds || 0) * 1000;
      await chrome.storage.local.set({ unlockExpiry: expiry });
      await updateRules();
      sendResponse({ ok: true, expiry });
    } else if (msg.type === 'clearUnlock') {
      await chrome.storage.local.set({ unlockExpiry: 0 });
      await updateRules();
      sendResponse({ ok: true });
    } else if (msg.type === 'checkUnlocked') {
      const unlocked = await isUnlocked();
      sendResponse({ unlocked });
    } else if (msg.type === 'hashPassword') {
      const hashed = await sha256(msg.password || '');
      sendResponse({ hash: hashed });
    } else if (msg.type === 'updateRulesNow') {
      await updateRules();
      sendResponse({ ok: true });
    } else {
      sendResponse({ ok: false, err: "unknown message" });
    }
  })();
  return true;
});
