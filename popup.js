document.addEventListener('DOMContentLoaded', () => {
  const discardedCountEl = document.getElementById('discarded-count');
  const autoToggleEl = document.getElementById('auto-toggle');
  const manualOptimizeBtn = document.getElementById('manual-optimize');

  // Load initial stats
  chrome.runtime.sendMessage({ action: "getStats" }, (response) => {
    if (response) {
      discardedCountEl.textContent = response.discardedCount;
      autoToggleEl.checked = response.autoDiscardEnabled;
    }
  });

  // Handle auto toggle
  autoToggleEl.addEventListener('change', (e) => {
    chrome.runtime.sendMessage({ action: "toggleAuto", value: e.target.checked });
  });

  // Handle manual optimize
  manualOptimizeBtn.addEventListener('click', () => {
    const originalText = manualOptimizeBtn.textContent;
    manualOptimizeBtn.textContent = "Optimizing...";

    chrome.runtime.sendMessage({ action: "manualOptimize" }, () => {
      setTimeout(() => {
        manualOptimizeBtn.textContent = originalText;
      }, 500); // Minimum time to show text change for UX
    });
  });

  // Listen for updates from background
  chrome.runtime.onMessage.addListener((request) => {
    if (request.action === "updateStats") {
      if (request.discardedCount !== undefined) {
        discardedCountEl.textContent = request.discardedCount;
      }
      if (request.autoDiscardEnabled !== undefined) {
        autoToggleEl.checked = request.autoDiscardEnabled;
      }
    }
  });
});
