let autoDiscardEnabled = true;
let discardedCount = 0;
const tabActivity = new Map();
const INACTIVE_THRESHOLD = 5 * 60 * 1000; // 5 minutes

chrome.storage.local.get(['autoDiscardEnabled', 'discardedCount'], (result) => {
  if (result.autoDiscardEnabled !== undefined) autoDiscardEnabled = result.autoDiscardEnabled;
  if (result.discardedCount !== undefined) discardedCount = result.discardedCount;
});

// Track tab activity to know what to unload
chrome.tabs.onActivated.addListener((activeInfo) => {
  tabActivity.set(activeInfo.tabId, Date.now());
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.active) {
    tabActivity.set(tabId, Date.now());
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabActivity.delete(tabId);
});

// Periodic alarm for cleanup
chrome.alarms.create("cleanupAlarm", { periodInMinutes: 1 });

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "cleanupAlarm" && autoDiscardEnabled) {
    aggressivelyOptimize();
  }
});

async function aggressivelyOptimize() {
  const tabs = await chrome.tabs.query({ active: false, discarded: false, audible: false, pinned: false });
  const now = Date.now();

  for (const tab of tabs) {
    const lastActive = tabActivity.get(tab.id) || 0;
    
    if (lastActive === 0) {
      tabActivity.set(tab.id, now);
    } else if (now - lastActive > INACTIVE_THRESHOLD) {
      discardTab(tab.id);
    }
  }
}

// Ensure all tabs have baseline activity time on load
chrome.runtime.onInstalled.addListener(() => {
  chrome.tabs.query({}, (tabs) => {
    const now = Date.now();
    for (const tab of tabs) {
      tabActivity.set(tab.id, now);
    }
  });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.tabs.query({}, (tabs) => {
    const now = Date.now();
    for (const tab of tabs) {
      tabActivity.set(tab.id, now);
    }
  });
});

async function discardTab(tabId) {
  try {
    await chrome.tabs.discard(tabId);
    discardedCount++;
    chrome.storage.local.set({ discardedCount });
    chrome.runtime.sendMessage({ action: 'updateStats', discardedCount }).catch(() => {});
  } catch (e) {
    console.error("Failed to discard tab:", e);
  }
}

// Commands mapping (Custom Shortcuts)
chrome.commands.onCommand.addListener(async (command) => {
  if (command === "discard_all_inactive") {
    const tabs = await chrome.tabs.query({ active: false, discarded: false, audible: false, pinned: false });
    for (const tab of tabs) {
      discardTab(tab.id);
    }
  } else if (command === "toggle_auto_discard") {
    autoDiscardEnabled = !autoDiscardEnabled;
    chrome.storage.local.set({ autoDiscardEnabled });
    chrome.runtime.sendMessage({ action: 'updateStats', autoDiscardEnabled }).catch(() => {});
  } else if (command === "pin_current") {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      chrome.tabs.update(tab.id, { pinned: !tab.pinned });
    }
  }
});

// Listener for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "getStats") {
    sendResponse({ discardedCount, autoDiscardEnabled });
  } else if (request.action === "toggleAuto") {
    autoDiscardEnabled = request.value;
    chrome.storage.local.set({ autoDiscardEnabled });
    sendResponse({ success: true });
  } else if (request.action === "manualOptimize") {
    (async () => {
      const tabs = await chrome.tabs.query({ active: false, discarded: false, audible: false, pinned: false });
      for (const tab of tabs) {
        discardTab(tab.id);
      }
      sendResponse({ success: true });
    })();
    return true; // Keep channel open for async response
  }
});
