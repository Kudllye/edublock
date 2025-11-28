// options.js
document.addEventListener('DOMContentLoaded', () => {
  const blockedList = document.getElementById('blockedList');
  const saveList = document.getElementById('saveList');
  const listFeedback = document.getElementById('listFeedback');

  const oldPwd = document.getElementById("oldPwd");
  const oldPwdContainer = document.getElementById("oldPwdContainer");
  const newPwd = document.getElementById('newPwd');
  const confirmPwd = document.getElementById('confirmPwd');
  const savePwd = document.getElementById('savePwd');
  const pwdFeedback = document.getElementById('pwdFeedback');
  const firstTimeSetupMsg = document.getElementById('firstTimeSetupMsg');

  const clearUnlock = document.getElementById('clearUnlock');
  const updateRulesNow = document.getElementById('updateRulesNow');
  const actionFeedback = document.getElementById('actionFeedback');

  const enablePremiumBtn = document.getElementById("enablePremium");
  const disablePremiumBtn = document.getElementById("disablePremium");
  const masterKeyPremium = document.getElementById("masterKeyPremium");
  const premiumFeedback = document.getElementById("premiumFeedback");

  // Check initialization state
  chrome.storage.local.get(['blockedSites', 'isPremium', 'passwordHash'], data => {
    // Fill blocked list
    blockedList.value = (data.blockedSites || []).join("\n");

    // Check Premium status
    if (data.isPremium) {
      premiumFeedback.style.color = "var(--success-color)";
      premiumFeedback.textContent = "Premium Activo";
      enablePremiumBtn.parentElement.style.display = 'none'; // hide input group
      disablePremiumBtn.style.display = 'block';
    } else {
      disablePremiumBtn.style.display = 'none';
    }

    // Check Password status
    if (!data.passwordHash) {
      // First time setup
      oldPwdContainer.style.display = 'none';
      firstTimeSetupMsg.style.display = 'block';
    }
  });

  // Save Blocked List
  saveList.addEventListener('click', () => {
    chrome.storage.local.get(["isPremium"], data => {
      const isPremium = data.isPremium;
      const lines = blockedList.value.split('\n').map(l => l.trim()).filter(l => l);

      if (!isPremium && lines.length > 5) {
        listFeedback.style.color = "var(--danger-color)";
        listFeedback.textContent = `Versión Gratuita: Máximo 5 sitios. Tienes ${lines.length}.`;
        return;
      }

      chrome.storage.local.set({ blockedSites: lines }, () => {
        listFeedback.style.color = "var(--success-color)";
        listFeedback.textContent = "Lista guardada correctamente.";
        setTimeout(() => { listFeedback.textContent = ""; }, 3000);
        chrome.runtime.sendMessage({ type: "updateRulesNow" });
      });
    });
  });

  // Save Password
  savePwd.addEventListener('click', () => {
    pwdFeedback.textContent = "";
    const newPwdValue = newPwd.value;
    const confirmValue = confirmPwd.value;
    const oldPwdValue = oldPwd.value;

    if (!newPwdValue || newPwdValue.length < 4) {
      pwdFeedback.style.color = "var(--danger-color)";
      pwdFeedback.textContent = "La contraseña debe tener al menos 4 caracteres.";
      return;
    }
    if (newPwdValue !== confirmValue) {
      pwdFeedback.style.color = "var(--danger-color)";
      pwdFeedback.textContent = "Las contraseñas no coinciden.";
      return;
    }

    chrome.storage.local.get(["passwordHash", "adminMasterHash"], data => {
      // Logic: If no passwordHash exists, we don't check old password.
      // If passwordHash exists, we must check old password.

      const isFirstTime = !data.passwordHash;

      if (isFirstTime) {
        // Direct set
        setNewPassword(newPwdValue);
      } else {
        // Validate old
        chrome.runtime.sendMessage({ type: "hashPassword", password: oldPwdValue || "" }, res => {
          const oldHash = res.hash;
          // Valid if matches user password OR admin master password (recovery)
          const validOld = (oldHash === data.passwordHash) || (oldHash === data.adminMasterHash);

          if (!validOld) {
            pwdFeedback.style.color = "var(--danger-color)";
            pwdFeedback.textContent = "La contraseña anterior es incorrecta.";
            return;
          }
          setNewPassword(newPwdValue);
        });
      }
    });
  });

  function setNewPassword(pwd) {
    chrome.runtime.sendMessage({ type: "hashPassword", password: pwd }, res => {
      chrome.storage.local.set({ passwordHash: res.hash }, () => {
        pwdFeedback.style.color = "var(--success-color)";
        pwdFeedback.textContent = "Contraseña actualizada.";
        newPwd.value = "";
        confirmPwd.value = "";
        oldPwd.value = "";

        // Update UI state if it was first time
        oldPwdContainer.style.display = 'block';
        firstTimeSetupMsg.style.display = 'none';
      });
    });
  }

  // Quick Actions
  clearUnlock.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'clearUnlock' }, () => {
      actionFeedback.style.color = "var(--success-color)";
      actionFeedback.textContent = "Bloqueo activado.";
      setTimeout(() => { actionFeedback.textContent = ""; }, 3000);
    });
  });

  updateRulesNow.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'updateRulesNow' }, resp => {
      actionFeedback.style.color = "var(--success-color)";
      actionFeedback.textContent = "Reglas actualizadas.";
      setTimeout(() => { actionFeedback.textContent = ""; }, 3000);
    });
  });

  // Premium
  enablePremiumBtn.addEventListener("click", () => {
    const key = masterKeyPremium.value || "";
    if(!key) return;

    chrome.runtime.sendMessage({ type: "hashPassword", password: key }, res => {
      chrome.storage.local.get(["adminMasterHash"], data => {
        if (res.hash === data.adminMasterHash) {
          chrome.storage.local.set({ isPremium: true }, () => {
            premiumFeedback.style.color = "var(--success-color)";
            premiumFeedback.textContent = "¡Premium Activado!";
            enablePremiumBtn.parentElement.style.display = 'none';
            disablePremiumBtn.style.display = 'block';
            chrome.runtime.sendMessage({ type: "updateRulesNow" });
          });
        } else {
          premiumFeedback.style.color = "var(--danger-color)";
          premiumFeedback.textContent = "Clave Maestra incorrecta.";
        }
      });
    });
  });

  disablePremiumBtn.addEventListener("click", () => {
    chrome.storage.local.set({ isPremium: false }, () => {
      premiumFeedback.style.color = "var(--text-muted)";
      premiumFeedback.textContent = "Premium desactivado.";
      enablePremiumBtn.parentElement.style.display = 'flex';
      disablePremiumBtn.style.display = 'none';
      masterKeyPremium.value = "";
      chrome.runtime.sendMessage({ type: "updateRulesNow" });
    });
  });

});
