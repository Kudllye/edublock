// options.js
document.addEventListener('DOMContentLoaded', () => {
  const blockedList = document.getElementById('blockedList');
  const saveList = document.getElementById('saveList');
  const newPwd = document.getElementById('newPwd');
  const confirmPwd = document.getElementById('confirmPwd');
  const savePwd = document.getElementById('savePwd');
  const pwdFeedback = document.getElementById('pwdFeedback');
  const clearUnlock = document.getElementById('clearUnlock');
  const updateRulesNow = document.getElementById('updateRulesNow');
  const generalFeedback = document.getElementById('generalFeedback');

  const enablePremiumBtn = document.getElementById("enablePremium");
  const disablePremiumBtn = document.getElementById("disablePremium");
  const masterKeyPremium = document.getElementById("masterKeyPremium");
  const premiumFeedback = document.getElementById("premiumFeedback");
  const oldPwd = document.getElementById("oldPwd");

  // cargar lista actual
  chrome.storage.local.get(['blockedSites', 'isPremium'], data => {
    blockedList.value = (data.blockedSites || []).join("\n");
    if (data.isPremium) {
      premiumFeedback.style.color = "green";
      premiumFeedback.textContent = "Premium activo";
    }
  });

  saveList.addEventListener('click', () => {
    chrome.storage.local.get(["isPremium"], data => {
      const isPremium = data.isPremium;
      const lines = blockedList.value.split('\n').map(l => l.trim()).filter(l => l);
      if (!isPremium && lines.length > 5) {
        generalFeedback.style.color = "#d32f2f";
        generalFeedback.textContent = "Versión básica: Máximo 5 sitios bloqueados.";
        return;
      }
      chrome.storage.local.set({ blockedSites: lines }, () => {
        generalFeedback.style.color = "green";
        generalFeedback.textContent = "Lista guardada.";
        chrome.runtime.sendMessage({ type: "updateRulesNow" });
      });
    });
  });

  savePwd.addEventListener('click', () => {
    pwdFeedback.textContent = "";
    const old = oldPwd.value || "";
    const newPwdValue = newPwd.value;
    const confirmValue = confirmPwd.value;

    if (!newPwdValue || newPwdValue.length < 4) {
      pwdFeedback.style.color = "#d32f2f";
      pwdFeedback.textContent = "La nueva clave debe tener al menos 4 caracteres.";
      return;
    }
    if (newPwdValue !== confirmValue) {
      pwdFeedback.style.color = "#d32f2f";
      pwdFeedback.textContent = "Las claves no coinciden.";
      return;
    }

    chrome.storage.local.get(["passwordHash", "adminMasterHash"], data => {
      chrome.runtime.sendMessage({ type: "hashPassword", password: old }, res => {
        const oldHash = res.hash;
        const validOld = oldHash === data.passwordHash || oldHash === data.adminMasterHash;
        if (!validOld) {
          pwdFeedback.style.color = "#d32f2f";
          pwdFeedback.textContent = "La contraseña anterior no es correcta.";
          return;
        }
        chrome.runtime.sendMessage({ type: "hashPassword", password: newPwdValue }, res2 => {
          chrome.storage.local.set({ passwordHash: res2.hash }, () => {
            pwdFeedback.style.color = "green";
            pwdFeedback.textContent = "Contraseña actualizada correctamente.";
            newPwd.value = ""; confirmPwd.value = ""; oldPwd.value = "";
          });
        });
      });
    });
  });

  clearUnlock.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'clearUnlock' }, () => {
      generalFeedback.style.color = "green";
      generalFeedback.textContent = "Bloqueo forzado activado ahora.";
    });
  });

  updateRulesNow.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'updateRulesNow' }, resp => {
      generalFeedback.style.color = "green";
      generalFeedback.textContent = "Reglas actualizadas.";
    });
  });

  enablePremiumBtn.addEventListener("click", () => {
    const key = masterKeyPremium.value || "";
    chrome.runtime.sendMessage({ type: "hashPassword", password: key }, res => {
      chrome.storage.local.get(["adminMasterHash"], data => {
        if (res.hash === data.adminMasterHash) {
          chrome.storage.local.set({ isPremium: true }, () => {
            premiumFeedback.style.color = "green";
            premiumFeedback.textContent = "Versión Premium activada.";
            chrome.runtime.sendMessage({ type: "updateRulesNow" });
          });
        } else {
          premiumFeedback.style.color = "#d32f2f";
          premiumFeedback.textContent = "Clave maestra incorrecta.";
        }
      });
    });
  });

  disablePremiumBtn.addEventListener("click", () => {
    chrome.storage.local.set({ isPremium: false }, () => {
      premiumFeedback.style.color = "green";
      premiumFeedback.textContent = "Versión Premium desactivada.";
      chrome.runtime.sendMessage({ type: "updateRulesNow" });
    });
  });

});
