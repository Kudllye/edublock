// popup.js
document.addEventListener('DOMContentLoaded', async () => {
  const durationInput = document.getElementById('duration');
  const unlockBtn = document.getElementById('unlockBtn');
  const openOptions = document.getElementById('openOptions');
  const status = document.getElementById('unlockedText');
  const feedback = document.getElementById('feedback');

  async function refreshStatus() {
    chrome.runtime.sendMessage({ type: 'checkUnlocked' }, resp => {
      if (resp && resp.unlocked) {
        status.textContent = "DESBLOQUEADO (temporal)";
        status.style.color = "green";
      } else {
        status.textContent = "BLOQUEADO";
        status.style.color = "#d84315";
      }
    });
  }

  refreshStatus();

  openOptions.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  unlockBtn.addEventListener('click', async () => {
    feedback.textContent = "";
    const minutes = parseInt(durationInput.value) || 10;
    const pwd = prompt("Introduce la clave de desbloqueo:");
    if (!pwd) {
      feedback.textContent = "Clave no ingresada.";
      return;
    }
    chrome.storage.local.get(['passwordHash'], async (data) => {
      const stored = data.passwordHash || "";
      if (!stored) {
        feedback.textContent = "No hay clave configurada. Ve a 'Administrar lista y clave'.";
        return;
      }
      chrome.runtime.sendMessage({ type: 'hashPassword', password: pwd }, async res => {
        if (res.hash === stored) {
          chrome.runtime.sendMessage({ type: 'setUnlock', durationSeconds: minutes * 60 }, r => {
            feedback.style.color = "green";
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
          feedback.style.color = "#d32f2f";
          feedback.textContent = "Clave incorrecta.";
        }
      });
    });
  });
});
