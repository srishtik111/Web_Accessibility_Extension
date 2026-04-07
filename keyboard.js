document.getElementById("checkBtn").addEventListener("click", () => {

  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {

    chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      function: runKeyboardCheck
    });

  });

});

function runKeyboardCheck() {

  const interactiveElements = document.querySelectorAll(
    "a, button, input, textarea, select, [onclick], [role='button']"
  );

  interactiveElements.forEach(el => {

    if (el.tabIndex < 0) {

      console.warn("Keyboard inaccessible element:", el);

      el.style.outline = "3px solid red";

    }

  });

  const tabElements = document.querySelectorAll("[tabindex]");

  tabElements.forEach(el => {

    const value = parseInt(el.getAttribute("tabindex"));

    if (value > 0) {

      console.warn("Avoid tabindex greater than 0:", el);

      el.style.outline = "3px solid orange";

    }

  });

  alert("Keyboard Accessibility Check Completed");

}
