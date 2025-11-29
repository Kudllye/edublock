// service-worker.js
const BLOCK_RULE_PREFIX = 1000;
const MAX_RULES = 1000;
const ADMIN_MASTER_PASSWORD = "ADMIN123!";

async function sha256(text) {
  const enc = new TextEncoder();
  const data = enc.encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

async function ensureAdminHash() {
  try {
    const { adminMasterHash } = await chrome.storage.local.get(['adminMasterHash']);
    if (!adminMasterHash) {
      const h = await sha256(ADMIN_MASTER_PASSWORD);
      await chrome.storage.local.set({ adminMasterHash: h });
      console.log("Admin hash initialized.");
    }
  } catch (e) {
    console.error("Error initializing admin hash:", e);
  }
}

async function getSettings() {
  return new Promise(resolve => {
    chrome.storage.local.get({
      blockedSites: ["facebook.com", "twitter.com", "instagram.com", "youtube.com", "tiktok.com"],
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
  try {
    const { blockedSites, isPremium } = await getSettings();
    const unlocked = await isUnlocked();

    // Clear existing dynamic rules in our range
    const existing = await chrome.declarativeNetRequest.getDynamicRules();
    const existingIds = existing
      .map(r => r.id)
      .filter(i => i >= BLOCK_RULE_PREFIX && i < BLOCK_RULE_PREFIX + MAX_RULES);

    if (unlocked) {
      if (existingIds.length > 0) {
        await chrome.declarativeNetRequest.updateDynamicRules({
          removeRuleIds: existingIds
        });
      }
      return;
    }

    // Prepare list
    let sitesToBlock = (blockedSites || []).map(s => s.trim()).filter(s => s);

    // Apply Premium Limit
    if (!isPremium && sitesToBlock.length > 5) {
      sitesToBlock = sitesToBlock.slice(0, 5);
    }

    const redirectUrl = chrome.runtime.getURL("blocked.html");
    const rules = [];
    let id = BLOCK_RULE_PREFIX;

    sitesToBlock.forEach(domain => {
      // Basic sanitization to avoid invalid rules
      const cleanDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
      if (!cleanDomain) return;

      rules.push({
        id: id++,
        priority: 1,
        action: {
          type: "redirect",
          redirect: { url: redirectUrl }
        },
        condition: {
          urlFilter: `||${cleanDomain}^`,
          resourceTypes: ["main_frame"]
        }
      });
    });

    // Update rules safely
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: existingIds,
      addRules: rules
    });

  } catch (err) {
    console.error("Error updating rules:", err);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await ensureAdminHash();
  await updateRules();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") {
    // Debounce or just run? Run is fine for now.
    updateRules();
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Use a wrapper async function to handle promises
  const handleMessage = async () => {
    try {
      if (msg.type === 'setUnlock') {
        const expiry = Date.now() + Math.max(0, msg.durationSeconds || 0) * 1000;
        await chrome.storage.local.set({ unlockExpiry: expiry });
        await updateRules(); // Ensure rules are cleared immediately
        return { ok: true, expiry };
      }

      if (msg.type === 'clearUnlock') {
        await chrome.storage.local.set({ unlockExpiry: 0 });
        await updateRules(); // Ensure rules are re-applied immediately
        return { ok: true };
      }

      if (msg.type === 'checkUnlocked') {
        const unlocked = await isUnlocked();
        return { unlocked };
      }

      if (msg.type === 'hashPassword') {
        const hashed = await sha256(msg.password || '');
        return { hash: hashed };
      }

      if (msg.type === 'updateRulesNow') {
        await updateRules();
        return { ok: true };
      }

      return { ok: false, err: "unknown message" };
    } catch (e) {
      console.error("Message handler error:", e);
      return { ok: false, err: e.toString() };
    }
  };

  handleMessage().then(sendResponse);
  return true; // Keep channel open
});
