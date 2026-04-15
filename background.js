chrome.action.onClicked.addListener((tab) => {
  chrome.storage.local.get(["a11yEnabled"], (res) => {
    const newState = !res.a11yEnabled;

    chrome.storage.local.set({ a11yEnabled: newState }, () => {
      // Show ON/OFF badge
      chrome.action.setBadgeText({
        text: newState ? "ON" : "OFF",
        tabId: tab.id
      });

      chrome.action.setBadgeBackgroundColor({
        color: newState ? "#16a34a" : "#dc2626"
      });

      // Reload page to apply change
      chrome.tabs.reload(tab.id);
    });
  });
});
