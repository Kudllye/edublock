// popup.js
document.addEventListener('DOMContentLoaded', async () => {
  const durationInput = document.getElementById('duration');
  const unlockBtn = document.getElementById('unlockBtn');
  const cancelBtn = document.getElementById('cancelBtn');
  const openOptions = document.getElementById('openOptions');
  const status = document.getElementById('unlockedText');
  const feedback = document.getElementById('feedback');

  const passwordContainer = document.getElementById('passwordContainer');
  const unlockPassword = document.getElementById('unlockPassword');
  const unlockSection = document.getElementById('unlockSection');
  const lockedActions = document.getElementById('lockedActions');
  const lockNowBtn = document.getElementById('lockNowBtn');

  let isPasswordInputVisible = false;

  async function refreshStatus() {
    chrome.runtime.sendMessage({ type: 'checkUnlocked' }, resp => {
      if (resp && resp.unlocked) {
        status.textContent = "DESBLOQUEADO";
        status.className = "status-text status-unlocked";

        unlockSection.style.display = 'none';
        lockedActions.style.display = 'block';
      } else {
        status.textContent = "BLOQUEADO";
        status.className = "status-text status-locked";

        unlockSection.style.display = 'block';
        lockedActions.style.display = 'none';
        resetUnlockForm();
      }
    });
  }

  function resetUnlockForm() {
    isPasswordInputVisible = false;
    passwordContainer.style.display = 'none';
    unlockPassword.value = '';
    unlockBtn.textContent = "Desbloquear";
    cancelBtn.style.display = 'none';
    feedback.textContent = '';
  }

  refreshStatus();

  openOptions.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // Handle Unlock Button Click
  unlockBtn.addEventListener('click', async () => {
    feedback.textContent = "";

    // If password input is not visible, show it
    if (!isPasswordInputVisible) {
      // Check if password exists first
      chrome.storage.local.get(['passwordHash'], async (data) => {
        const stored = data.passwordHash || "";
        if (!stored) {
          feedback.textContent = "Sin contraseña configurada. Ve a Configuración.";
          feedback.style.color = "var(--danger-color)";
          return;
        }

        isPasswordInputVisible = true;
        passwordContainer.style.display = 'block';
        unlockBtn.textContent = "Confirmar Desbloqueo";
        cancelBtn.style.display = 'block';
        unlockPassword.focus();
      });
      return;
    }

    // Attempt to unlock
    const minutes = parseInt(durationInput.value) || 10;
    const pwd = unlockPassword.value;

    if (!pwd) {
      feedback.textContent = "Ingresa tu contraseña.";
      feedback.style.color = "var(--danger-color)";
      return;
    }

    chrome.runtime.sendMessage({ type: 'hashPassword', password: pwd }, async res => {
      chrome.storage.local.get(['passwordHash'], async (data) => {
        if (res.hash === data.passwordHash) {
          chrome.runtime.sendMessage({ type: 'setUnlock', durationSeconds: minutes * 60 }, r => {
            feedback.style.color = "var(--success-color)";
            feedback.textContent = `Desbloqueado por ${minutes} min.`;
            refreshStatus();
            chrome.notifications?.create({
              type: "basic",
              iconUrl: "icons/icon48.png",
              title: "Site Locker",
              message: `Sitios desbloqueados por ${minutes} minutos`
            });
          });
        } else {
          feedback.style.color = "var(--danger-color)";
          feedback.textContent = "Contraseña incorrecta.";
        }
      });
    });
  });

  cancelBtn.addEventListener('click', () => {
    resetUnlockForm();
  });

  lockNowBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'clearUnlock' }, () => {
        refreshStatus();
        feedback.textContent = "Bloqueo reactivado.";
        feedback.style.color = "var(--success-color)";
    });
  });

  // Allow pressing Enter in password field
  unlockPassword.addEventListener('keyup', (event) => {
    if (event.key === 'Enter') {
      unlockBtn.click();
    }
  });
});
