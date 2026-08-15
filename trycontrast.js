chrome.storage.local.get(["a11yEnabled"], (res) => {
  if (!res.a11yEnabled) return;

  window.addEventListener("load", () => {
    setTimeout(initAccessibilityScanner, 1500);
  });
});

function initAccessibilityScanner() {
  (function () {
    if (document.getElementById("a11y-panel")) return;

    let issues = [];
    let axeResults = null;

    // ─── WCAG ISSUE DEFINITIONS ────────────────────────────────────────────────
    const ISSUES = {
      IMG_ALT: {
        wcag: "1.1.1", principle: "Perceivable", severity: "critical",
        title: "Image missing alt attribute",
        why: "Screen readers announce images by filename if alt is absent.",
        fix: 'Add alt="description" or alt="" for decorative images.',
        code: '<img src="photo.jpg" alt="Team celebrating product launch">'
      },
      IMG_ALT_FILENAME: {
        wcag: "1.1.1", principle: "Perceivable", severity: "moderate",
        title: "Alt text looks like a filename",
        why: "Alt text like 'img_001.png' gives no useful information.",
        fix: "Replace with a meaningful description of the image.",
        code: '<img src="img_001.png" alt="Bar chart showing Q3 revenue growth">'
      },
      VIDEO_CAPTIONS: {
        wcag: "1.2.2", principle: "Perceivable", severity: "critical",
        title: "Video missing captions track",
        why: "Deaf users cannot access audio content without captions.",
        fix: "Add a <track kind='captions'> element inside <video>.",
        code: '<video>\n  <track kind="captions" src="captions.vtt" srclang="en">\n</video>'
      },
      AUDIO_TRANSCRIPT: {
        wcag: "1.2.1", principle: "Perceivable", severity: "moderate",
        title: "Audio element without transcript link",
        why: "Audio-only content needs a text alternative nearby.",
        fix: "Add a visible link to a transcript near the audio element.",
        code: '<audio src="talk.mp3"></audio>\n<a href="transcript.html">Read transcript</a>'
      },
      COLOR_CONTRAST: {
        wcag: "1.4.3", principle: "Perceivable", severity: "moderate",
        title: "Insufficient colour contrast",
        why: "Low contrast text is unreadable for users with low vision.",
        fix: "Ensure text-to-background contrast >= 4.5:1 (3:1 for large text).",
        code: "/* Good: black on white = 21:1 */\ncolor: #000;\nbackground: #fff;"
      },
      NO_TEXT_RESIZE: {
        wcag: "1.4.4", principle: "Perceivable", severity: "moderate",
        title: "Font size set in px (may block text resize)",
        why: "Users who set large browser fonts cannot override pixel sizes.",
        fix: "Use rem or em units for font sizes.",
        code: "body { font-size: 1rem; }"
      },
      SKIP_LINK: {
        wcag: "2.4.1", principle: "Operable", severity: "moderate",
        title: "No skip navigation link",
        why: "Keyboard users must tab through all nav links on every page.",
        fix: "Add a visually-hidden skip link as the first focusable element.",
        code: '<a href="#main" class="skip-link">Skip to main content</a>'
      },
      KEYBOARD_INACCESSIBLE: {
        wcag: "2.1.1", principle: "Operable", severity: "critical",
        title: "Interactive element not keyboard accessible",
        why: "Keyboard and switch users cannot activate this element.",
        fix: "Use <button> or add tabindex='0' and a keydown handler.",
        code: '<div role="button" tabindex="0"\n  onclick="fn()" onkeydown="if(event.key===\'Enter\'||event.key===\' \')fn()">'
      },
      TABINDEX_POSITIVE: {
        wcag: "2.4.3", principle: "Operable", severity: "moderate",
        title: "Positive tabindex breaks tab order",
        why: "tabindex > 0 creates a confusing custom tab order.",
        fix: "Remove positive tabindex values; use DOM order instead.",
        code: '<!-- Use tabindex="0" or tabindex="-1" only -->'
      },
      FOCUS_VISIBLE: {
        wcag: "2.4.7", principle: "Operable", severity: "moderate",
        title: "Focus indicator may be invisible",
        why: "Keyboard users cannot see which element is focused.",
        fix: "Never use outline:none without a custom visible focus style.",
        code: ':focus-visible {\n  outline: 3px solid #005fcc;\n  outline-offset: 2px;\n}'
      },
      AUTOPLAY: {
        wcag: "2.2.2", principle: "Operable", severity: "moderate",
        title: "Media autoplays",
        why: "Autoplaying content is distracting and can disorient screen reader users.",
        fix: "Remove autoplay or provide a pause mechanism within 3 seconds.",
        code: '<video controls src="video.mp4"></video>'
      },
      LANG_MISSING: {
        wcag: "3.1.1", principle: "Understandable", severity: "critical",
        title: "Page missing lang attribute",
        why: "Screen readers cannot select the correct language profile.",
        fix: 'Add lang to the <html> element.',
        code: '<html lang="en">'
      },
      INPUT_LABEL: {
        wcag: "1.3.1", principle: "Perceivable", severity: "critical",
        title: "Form input missing label",
        why: "Unlabelled inputs are invisible to screen readers.",
        fix: "Use <label for>, aria-label, or aria-labelledby.",
        code: '<label for="email">Email</label>\n<input id="email" type="email">'
      },
      INPUT_AUTOCOMPLETE: {
        wcag: "1.3.5", principle: "Perceivable", severity: "moderate",
        title: "Personal data input missing autocomplete",
        why: "Users with cognitive disabilities benefit from autofill.",
        fix: "Add an appropriate autocomplete attribute.",
        code: '<input type="email" autocomplete="email">\n<input type="tel" autocomplete="tel">'
      },
      BUTTON_NAME: {
        wcag: "4.1.2", principle: "Robust", severity: "moderate",
        title: "Button missing accessible name",
        why: "Icon-only buttons have no accessible name for screen readers.",
        fix: "Add visible text, aria-label, or aria-labelledby.",
        code: '<button aria-label="Close dialog">\n  <svg aria-hidden="true">...</svg>\n</button>'
      },
      LINK_TEXT: {
        wcag: "2.4.4", principle: "Operable", severity: "moderate",
        title: "Link missing accessible text",
        why: "Empty or icon-only links are meaningless to screen readers.",
        fix: "Add visible text or aria-label describing the destination.",
        code: '<a href="/report" aria-label="Download annual report PDF">Download</a>'
      },
      TITLE_MISSING: {
        wcag: "2.4.2", principle: "Operable", severity: "moderate",
        title: "Page missing <title>",
        why: "Screen readers announce the page title on load.",
        fix: "Add a descriptive <title> inside <head>.",
        code: '<title>Product Dashboard - Acme Co</title>'
      },
      MISSING_ROLE: {
        wcag: "4.1.2", principle: "Robust", severity: "moderate",
        title: "Interactive element missing ARIA role",
        why: "Screen readers cannot announce the purpose of this element.",
        fix: "Add an appropriate role attribute.",
        code: '<div role="button" tabindex="0">Click me</div>'
      },
      DUPLICATE_ID: {
        wcag: "4.1.1", principle: "Robust", severity: "critical",
        title: "Duplicate ID on page",
        why: "ARIA relationships (labelledby, describedby) break with duplicate IDs.",
        fix: "Ensure every id attribute is unique across the entire page.",
        code: '<!-- Each id must appear only once -->\n<input id="email-field">\n<label for="email-field">Email</label>'
      },
      INVALID_ARIA_ROLE: {
        wcag: "4.1.2", principle: "Robust", severity: "critical",
        title: "Invalid ARIA role",
        why: "Unknown roles are ignored or misinterpreted by assistive technology.",
        fix: "Use only valid WAI-ARIA roles from the specification.",
        code: '<!-- Valid roles: button, dialog, navigation, main, etc. -->\n<div role="dialog">'
      },
      ARIA_REQUIRED_CHILD: {
        wcag: "4.1.2", principle: "Robust", severity: "moderate",
        title: "ARIA parent missing required child role",
        why: "e.g. role='list' requires role='listitem' children.",
        fix: "Ensure owned children have the correct role.",
        code: '<ul role="list">\n  <li role="listitem">Item</li>\n</ul>'
      },
      NO_LANDMARK: {
        wcag: "1.3.6", principle: "Perceivable", severity: "moderate",
        title: "Page missing landmark regions",
        why: "Screen reader users navigate by landmarks; without them they are lost.",
        fix: "Add <main>, <nav>, <header>, and <footer> (or equivalent roles).",
        code: '<header>...</header>\n<main id="main">...</main>\n<footer>...</footer>'
      }
    };

    const VALID_ARIA_ROLES = new Set([
      "alert", "alertdialog", "application", "article", "banner", "button", "cell", "checkbox",
      "columnheader", "combobox", "complementary", "contentinfo", "definition", "dialog",
      "directory", "document", "feed", "figure", "form", "grid", "gridcell", "group", "heading",
      "img", "link", "list", "listbox", "listitem", "log", "main", "marquee", "math", "menu",
      "menubar", "menuitem", "menuitemcheckbox", "menuitemradio", "navigation", "none",
      "note", "option", "presentation", "progressbar", "radio", "radiogroup", "region",
      "row", "rowgroup", "rowheader", "scrollbar", "search", "searchbox", "separator",
      "slider", "spinbutton", "status", "switch", "tab", "table", "tablist", "tabpanel",
      "term", "textbox", "timer", "toolbar", "tooltip", "tree", "treegrid", "treeitem"
    ]);

    const ARIA_REQUIRED_CHILDREN = {
      list: ["listitem"], listbox: ["option"],
      menu: ["menuitem", "menuitemcheckbox", "menuitemradio"],
      menubar: ["menuitem", "menuitemcheckbox", "menuitemradio"],
      radiogroup: ["radio"], tablist: ["tab"], tree: ["treeitem"],
      treegrid: ["row"], grid: ["row"], table: ["row"],
      row: ["cell", "gridcell", "columnheader", "rowheader"]
    };

// ───────────────── ALT TEXT AI SUGGESTION ─────────────────

// function generateAltText(img) {

//   let src = img.src || "";
//   let filename = src.split("/").pop()?.split(".")[0] || "";

//   filename = filename
//     .replace(/[-_]/g, " ")
//     .replace(/\d+/g, "")
//     .trim();

//   const useless = [
//     "image", "img", "photo", "picture",
//     "banner", "graphic", "logo", "icon"
//   ];

//   // Detect useless/generated filenames
// const garbagePatterns = [
//   /^[a-z0-9_-]{15,}$/i,
//   /^[a-z0-9]{1,3}$/i,
//   /gstatic/i,
//   /googleusercontent/i,
//   /blob/i,
//   /sprite/i,
//   /thumbnail/i,
//   /pixel/i,
//   /tracking/i,
//   /placeholder/i,
//   /default/i,
//   /avatar/i
// ];

// const isGarbageFilename =
//   garbagePatterns.some(pattern =>
//     pattern.test(filename)
//   );

// let filenameUseful =
//   filename &&
//   !useless.includes(filename.toLowerCase()) &&
//   !isGarbageFilename;

//   let caption = "";

//   const figure = img.closest("figure");

//   if (figure) {
//     const figcaption = figure.querySelector("figcaption");

//     if (figcaption) {
//       caption = figcaption.innerText.trim();
//     }
//   }

//   let nearbyText = "";

//   const parent = img.parentElement;

//   if (parent) {
//     nearbyText = parent.innerText
//       .replace(/\s+/g, " ")
//       .trim()
//       .slice(0, 100);
//   }

//   let type = "image";

//   const width = img.naturalWidth;
//   const height = img.naturalHeight;

//   if (width < 100 && height < 100) {
//     type = "icon";
//   }
//   else if (width > 1000 && height < 400) {
//     type = "banner";
//   }
//   else if (img.src.includes("logo")) {
//     type = "logo";
//   }

//   let suggestion = "";

//   if (caption) {
//     suggestion = caption;
//   }
//   else if (filenameUseful) {
//     const cleaned = filename
//     .replace(/[^\w\s-]/g, "")
//     .replace(/\b[a-zA-Z0-9]{10,}\b/g, "")
//     .replace(/\s+/g, " ")
//     .trim();

//   if (cleaned.length > 2) {
//     suggestion = `${type} showing ${cleaned}`;
//   }
//   }
//   else if (nearbyText.length > 10) {
//     suggestion = `${type} related to ${nearbyText}`;
//   }
//   else {

//   const ariaLabel =
//     img.getAttribute("aria-label") ||
//     img.parentElement?.getAttribute("aria-label");

//   if (ariaLabel && ariaLabel.length > 2) {
//     suggestion = `${type} representing ${ariaLabel}`;
//   }
//   else {
//     suggestion = `Decorative ${type}`;
//   }
// }

//   suggestion = suggestion
//     .replace(/\s+/g, " ")
//     .trim();

//   suggestion =
//     suggestion.charAt(0).toUpperCase() +
//     suggestion.slice(1);

//   return suggestion;
// }
function generateAltText(img) {

  let src = img.src || "";
  const rect = img.getBoundingClientRect();

const centerX = rect.left + rect.width / 2;
const centerY = rect.top + rect.height / 2;

  // Better filename extraction
  let filename = "";

  try {

    const url = new URL(src);

    filename = url.pathname
      .split("/")
      .pop() || "";

    filename = filename
      .replace(/\.[^.]+$/, "")
      .replace(/[-_]/g, " ")
      .trim();

  } catch {
    filename = "";
  }

  // Remove garbage filenames
  const garbagePatterns = [
    /^[a-z0-9]{1,3}$/i,
    /^[a-z0-9_-]{12,}$/i,
    /gstatic/i,
    /googleusercontent/i,
    /blob/i,
    /sprite/i,
    /tracking/i,
    /pixel/i,
    /placeholder/i,
    /default/i,
    /avatar/i,
    /logo/i,
    /icon/i
  ];

  const isGarbage =
    garbagePatterns.some(p => p.test(filename));



  // ───────── POSITION-BASED TEXT DETECTION ─────────

let nearbyText = "";

function cleanText(text) {

  return (text || "")
    .replace(/\s+/g, " ")
    .replace(/[^\w\s]/g, "")
    .trim();
}

// Find nearby visible text elements
const textCandidates = Array.from(
  document.querySelectorAll(
    "span, div, p, a, button, h1, h2, h3, h4"
  )
);

let bestMatch = "";
let bestDistance = Infinity;

textCandidates.forEach(el => {

  const text =
    cleanText(el.innerText);

  if (
    !text ||
    text.length < 2 ||
    text.length > 50
  ) return;

  const r = el.getBoundingClientRect();

  // Ignore invisible
  if (
    r.width === 0 ||
    r.height === 0
  ) return;

  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;

  const distance =
    Math.hypot(centerX - x, centerY - y);

  // Closest nearby text wins
  if (distance < bestDistance) {

    bestDistance = distance;
    bestMatch = text;
  }
});

nearbyText = bestMatch;

  // Figure caption
  let caption = "";

  const figure = img.closest("figure");

  if (figure) {
    const figcaption =
      figure.querySelector("figcaption");

    if (figcaption) {
      caption = figcaption.innerText.trim();
    }
  }

  // Detect type
  let type = "image";

  if (img.width < 80 && img.height < 80) {
    type = "icon";
  }

  if (img.src.toLowerCase().includes("logo")) {
    type = "logo";
  }

  // Build suggestion
  let suggestion = "";

  if (caption) {
    suggestion = caption;
  }

  else if (
    filename &&
    !isGarbage &&
    filename.length > 3
  ) {

    suggestion =
      `${type} showing ${filename}`;
  }
  else if (
  nearbyText &&
  nearbyText.length > 3
) {

  const text = nearbyText.toLowerCase();

// ───────── SMART CONTEXT DETECTION ─────────

const lowerSrc = (img.src || "").toLowerCase();
const lowerId = (img.id || "").toLowerCase();
const lowerClass = (img.className || "").toLowerCase();
const lowerAlt = (img.alt || "").toLowerCase();

const context = (
  nearbyText + " " +
  lowerSrc + " " +
  lowerId + " " +
  lowerClass + " " +
  lowerAlt
).toLowerCase();


// ───── IRCTC LOGO ─────
if (
  context.includes("irctc") &&
  (
    context.includes("logo") ||
    context.includes("rail")
  )
) {

  suggestion = "IRCTC railway logo";
}


// ───── DEALS BANNER ─────
else if (
  context.includes("deal")
) {

  suggestion = "IRCTC promotional deals banner";
}


// ───── ASK DISHA ─────
else if (
  context.includes("disha")
) {

  suggestion = "AskDisha AI assistant icon";
}


// ───── WHATSAPP ─────
else if (
  context.includes("whatsapp")
) {

  suggestion = "IRCTC WhatsApp support icon";
}


// ───── KOO ICON ─────
else if (
  context.includes("koo")
) {

  suggestion = "Koo social media icon";
}


// ───── TICKET / BOOKING ─────
else if (
  context.includes("book") ||
  context.includes("ticket")
) {

  suggestion = "Train ticket booking illustration";
}


// ───── TRAVEL ADS ─────
else if (
  context.includes("travel") ||
  context.includes("tour") ||
  context.includes("hotel") ||
  context.includes("flight")
) {

  suggestion = "Travel and tourism promotional banner";
}


// ───── HOME / FURNITURE ADS ─────
else if (
  context.includes("home") ||
  context.includes("kitchen") ||
  context.includes("furniture") ||
  context.includes("bedroom")
) {

  suggestion = "Home furnishing promotional banner";
}


// ───── ARIA LABEL DETECTION ─────
else {

  const aria =
    img.getAttribute("aria-label") ||
    img.parentElement?.getAttribute("aria-label");

  if (aria && aria.length > 2) {

    suggestion =
      `${type} representing ${aria}`;
  }

  else {

    // Clean nearby text
    const cleaned = nearbyText
      .replace(/[^\w\s]/g, "")
      .replace(/\b[a-zA-Z0-9]{10,}\b/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 40);

    if (cleaned.length > 3) {

      suggestion =
        `${type} related to ${cleaned}`;

    } else {

      suggestion =
        `Decorative ${type}`;
    }
  }
}
  

}

  // Cleanup
  suggestion = suggestion
    .replace(/\s+/g, " ")
    .trim();

  // Capitalize
  suggestion =
    suggestion.charAt(0).toUpperCase() +
    suggestion.slice(1);

  return suggestion;
}

    // ─── COLOUR UTILS ──────────────────────────────────────────────────────────
    function parseBgColor(el) {
      let node = el;
      while (node && node !== document.documentElement) {
        const bg = getComputedStyle(node).backgroundColor;//"rgb(255,0,0)"
        const nums = bg.match(/[\d.]+/g);//["255", "0", "0"]
        if (nums) {
          const [r, g, b, a = 1] = nums.map(Number);//["255", "0", "0"] → [255, 0, 0]
          if (parseFloat(a) > 0.05) return [r, g, b];
        }
        node = node.parentElement;//onr level up in dom tree
      }
      return [255, 255, 255];//white bg
    }

    function getLuminance([r, g, b]) {
      return [r, g, b].reduce((acc, v, i) => {
        v /= 255;
        v = v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);//g corr
        return acc + v * [0.2126, 0.7152, 0.0722][i];//apply human eye weight and sum to get luminance
      }, 0);
    }

    function getContrastRatio(fg, bg) {
      const L1 = getLuminance(fg), L2 = getLuminance(bg);
      return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);//light dark
    }

    function parseRGB(str) {
      const m = str.match(/[\d.]+/g);
      return m ? m.map(Number) : null;
    }

    function suggestAccessibleColor(fg, bg, isLargeText) {
      const target = isLargeText ? 3 : 4.5;

      function colorDistance(c1, c2) {
        return Math.sqrt(
          (c1[0] - c2[0]) ** 2 +
          (c1[1] - c2[1]) ** 2 +
          (c1[2] - c2[2]) ** 2
        );
      }

      function adjust([r, g, b], factor) {
        return [
          Math.max(0, Math.min(255, Math.round(r * factor))),
          Math.max(0, Math.min(255, Math.round(g * factor))),
          Math.max(0, Math.min(255, Math.round(b * factor)))
        ];
      }

      let best = null;
      let bestScore = -Infinity;

      

      // Try variations
      for (let f = 0.5; f <= 2; f += 0.05) {
        const c = adjust(fg, f);
        const ratio = getContrastRatio(c, bg);

        if (ratio < target) continue;

        const similarity = colorDistance(c, fg);

        // 🔥 Balance contrast + similarity
        const score = ratio * 2 - similarity * 0.05;

        if (score > bestScore) {
          bestScore = score;
          best = { color: c, ratio };
        }
      }

      // fallback
      if (!best) {
        const black = [0, 0, 0];
        const white = [255, 255, 255];

        const r1 = getContrastRatio(black, bg);
        const r2 = getContrastRatio(white, bg);

        best = r1 > r2 ? { color: black, ratio: r1 } : { color: white, ratio: r2 };
      }

      function toHex([r, g, b]) {
        return "#" + [r, g, b].map(x => x.toString(16).padStart(2, "0")).join("");
      }

      return {
        color: toHex(best.color),
        ratio: best.ratio.toFixed(2)
      };


    }



    // ─── ───────────────────────────────────────────────────────────────
    function visibleText(el) {//vis text in ele as used for constarct
      return (el.innerText || "").trim();
    }

    function isVisible(el) {
      if (!el.isConnected) return false;
      const s = getComputedStyle(el);
      return (
        s.display !== "none" &&
        s.visibility !== "hidden" &&
        parseFloat(s.opacity) > 0 &&
        el.offsetWidth > 0 &&
        el.offsetHeight > 0
      );
    }

    // ───  ─────────────────────────────────────────────
    // Each issue gets a numeric index. Elements store their issue indices.
    // A WeakMap maps element → { baseColor, baseOutline } for restore.
    const elementIssueMap = new Map(); // issueIndex → DOM element (or null)
    const elementStateMap = new WeakMap(); // el → { outline, outlineOffset } stors og state before hover highlight so we can restore it (the base issue outline stays via inline style, just the hover animation outline is removed on deactivate)

    // Inject keyframe animation into page head once
    const animStyle = document.createElement("style");//addcss for hover
    animStyle.id = "_a11y_anim";
    animStyle.textContent = `
      @keyframes _a11y_pulse {
        0%   { outline-color: #f59e0b; outline-width: 3px; }
        50%  { outline-color: #ef4444; outline-width: 5px; }
        100% { outline-color: #f59e0b; outline-width: 3px; }
      }
      ._a11y_hover_active {
        animation: _a11y_pulse 0.8s ease-in-out infinite !important;
        outline-style: solid !important;
        outline-offset: 3px !important;
        z-index: 99999 !important;
        position: relative !important;
      }
    `;
    document.head.appendChild(animStyle);

    // Floating label that appears near the highlighted element
    let floatingLabel = null;
    function getFloatingLabel() {
      if (!floatingLabel) {
        floatingLabel = document.createElement("div");//only 1 floating label f whole page, we just move it around and change text
        floatingLabel.id = "_a11y_float_label";
        Object.assign(floatingLabel.style, {
          position: "fixed",
          background: "#1e293b",
          color: "#fff",
          fontSize: "11px",
          fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif",
          fontWeight: "600",
          padding: "4px 8px",
          borderRadius: "5px",
          pointerEvents: "none",
          zIndex: "2147483646",
          display: "none",
          maxWidth: "220px",
          lineHeight: "1.4",
          boxShadow: "0 2px 8px rgba(0,0,0,0.3)"
        });
        document.body.appendChild(floatingLabel);//add to pg
      }
      return floatingLabel;
    }

    function showFloatingLabel(el, title) {
      const lbl = getFloatingLabel();//reuse the single floating label element, just change text and position
      lbl.textContent = title;//get issue
      lbl.style.display = "block";//make visible
      positionFloatingLabel(el);
    }

    function positionFloatingLabel(el) {
      const lbl = getFloatingLabel();
      if (!el || lbl.style.display === "none") return;
      const rect = el.getBoundingClientRect();//get pos of ele relative to viewport
      const panelWidth = 340;
      const margin = 6;
      let top = rect.top - 30;
      let left = rect.left;//plave right above ele aligned left
      // Keep within viewport (accounting for panel on right)
      const maxLeft = window.innerWidth - panelWidth - lbl.offsetWidth - margin;
      left = Math.min(Math.max(left, margin), maxLeft);
      if (top < margin) top = rect.bottom + margin;
      lbl.style.top = top + "px";
      lbl.style.left = left + "px";
    }

    function hideFloatingLabel() {
      const lbl = getFloatingLabel();
      lbl.style.display = "none";
    }

    // Highlight an element when hovering the panel card
    let activeHighlightEl = null;//keep track of currently highlighted element so we can remove highlight when hover another issue or move mouse away from issue card

    function activateHighlight(el, title) {
      if (!el || !el.isConnected) return;
      if (activeHighlightEl && activeHighlightEl !== el) deactivateHighlight(activeHighlightEl);

      // Save previous outline so we can restore it
      if (!elementStateMap.has(el)) {
        const s = el.style;
        elementStateMap.set(el, {
          outline: s.outline,
          outlineOffset: s.outlineOffset,
          position: s.position,
          zIndex: s.zIndex
        });
      }

      el.classList.add("_a11y_hover_active");
      activeHighlightEl = el;//apply highlight effect

      // Scroll element into view if off-screen 
      const rect = el.getBoundingClientRect();
      const inView = rect.top >= 0 && rect.bottom <= window.innerHeight;
      if (!inView) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }

      showFloatingLabel(el, title);
    }

    function deactivateHighlight(el) {
      if (!el) return;
      el.classList.remove("_a11y_hover_active");//remove hlight

      // Restore original outline (the base issue outline stays via inline style)
      const saved = elementStateMap.get(el);
      if (saved) {
        el.style.outline = saved.outline;
        el.style.outlineOffset = saved.outlineOffset;
        // Re-apply the issue outline color
        const issueOutline = el.getAttribute("data-a11y-outline");
        if (issueOutline) el.style.outline = issueOutline;
      }

      if (activeHighlightEl === el) activeHighlightEl = null;
      hideFloatingLabel();
    }

    const highlighted = new WeakSet();//track ele already hlighted so prevent dupicate

    function highlight(el, color, msg) {
      if (!highlighted.has(el)) {
        const outlineVal = `3px solid ${color}`;
        el.style.outline = outlineVal;
        el.setAttribute("data-a11y-outline", outlineVal);
        el.title = (el.title ? el.title + " | " : "") + "[a11y] " + msg;
        highlighted.add(el);
      }
    }

    const issueColors = { critical: "#dc2626", moderate: "#d97706" };

    // ─── SMART SUGGESTION ENGINE (no API — fully client-side) ────────────────

    function esc(str) {
      return String(str)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function elAttrs(el, ...names) {
      if (!el) return {};
      const out = {};
      names.forEach(n => { if (el.hasAttribute(n)) out[n] = el.getAttribute(n); });
      return out;
    }

    function elTag(el) { return el ? el.tagName.toLowerCase() : ""; }

    function elSnippet(el) {
      if (!el) return "";
      const tag = elTag(el);
      const id = el.id ? ` id="${el.id}"` : "";
      const cls = el.className && typeof el.className === "string" && el.className.trim()
        ? ` class="${el.className.trim().split(/\s+/).slice(0, 2).join(" ")}"` : "";
      const attrs = Array.from(el.attributes)
        .filter(a => !["style"].includes(a.name))
        .map(a => ` ${esc(a.name)}="${esc(a.value)}"`)
        .slice(0, 6).join("");
      const inner = (el.innerHTML || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
      return `&lt;${tag}${esc(id)}${esc(cls)}${attrs}&gt;${inner ? esc(inner) + "…" : ""}&lt;/${tag}&gt;`;
    }

    function codeBlock(code) {
      return `<pre style="margin:6px 0;padding:8px;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:6px;font-size:11px;line-height:1.6;overflow-x:auto;white-space:pre-wrap;word-break:break-word;color:#1e293b">${esc(code)}</pre>`;
    }

    function suggestionHTML(title, explanation, code) {
      return `
        <div style="margin-top:8px;padding:10px;background:#f0fdf4;border:1px solid #86efac;border-radius:6px">
          <div style="font-size:11px;font-weight:700;color:#166534;margin-bottom:4px">💡 Smart Suggestion</div>
          <div style="font-size:12px;color:#374151;line-height:1.6;margin-bottom:6px">${explanation}</div>
          ${code ? codeBlock(code) : ""}
        </div>`;
    }

    function generateSmartSuggestion(issue, el) {
      const key = issue.key;
      const tag = elTag(el);
      const src = el ? (el.getAttribute("src") || "") : "";
      const filename = src.split("/").pop().split("?")[0];
      const elId = el ? (el.id || "") : "";
      const elCls = el && typeof el.className === "string" ? el.className.trim().split(/\s+/)[0] : "";
      const selector = elId ? `#${elId}` : elCls ? `.${elCls}` : tag || "element";
      const innerText = el ? (el.innerText || "").trim().slice(0, 60) : "";

      // ── Per-issue smart logic ───────────────────────────────────────────────

      if (key === "IMG_ALT") {
        const guessedAlt = filename
          ? filename.replace(/[-_]/g, " ").replace(/\.(jpe?g|png|gif|svg|webp|bmp)$/i, "").trim()
          : "";
        const altSuggestion = guessedAlt ? `"${guessedAlt}"` : `"Describe what this image shows"`;
        return suggestionHTML(
          "Add descriptive alt text",
          `This <code>&lt;img&gt;</code> has no <code>alt</code> attribute. Add one that describes the image's content or purpose. If it is purely decorative, use <code>alt=""</code>.`,
          `<img src="${src}" alt=${altSuggestion}>`
        );
      }

      if (key === "IMG_ALT_FILENAME") {
        const current = el ? el.getAttribute("alt") : "";
        const cleaned = current.replace(/[-_]/g, " ").replace(/\.(jpe?g|png|gif|svg|webp|bmp)$/i, "").trim();
        return suggestionHTML(
          "Replace filename with a real description",
          `The current alt <code>"${esc(current)}"</code> is a filename, not a description. Replace it with meaningful text that conveys the image's purpose.`,
          `<img src="${src}" alt="${cleaned || "Describe what this image shows"}">`
        );
      }

      if (key === "VIDEO_CAPTIONS") {
        const videoSrc = src || (el ? (el.querySelector("source")?.src || "") : "");
        const baseName = videoSrc.split("/").pop().replace(/\.\w+$/, "") || "video";
        return suggestionHTML(
          "Add a captions track",
          `Add a <code>&lt;track&gt;</code> element with <code>kind="captions"</code> inside this <code>&lt;video&gt;</code>. Create a <code>.vtt</code> file with timed captions.`,
          `<video${src ? ` src="${src}"` : ""} controls>\n  <track kind="captions" src="${baseName}-captions.vtt" srclang="en" label="English">\n</video>`
        );
      }

      if (key === "AUDIO_TRANSCRIPT") {
        return suggestionHTML(
          "Link a transcript near the audio",
          `Place a visible link to a text transcript immediately after the <code>&lt;audio&gt;</code> element so all users can access the content.`,
          `<audio src="${src}" controls></audio>\n<p><a href="${src.replace(/\.\w+$/, "")}-transcript.html">Read transcript</a></p>`
        );
      }

      if (key === "COLOR_CONTRAST") {
        const extra = issue.extra || {};
        const suggested = extra.suggestedColor || "#000000";
        const ratio = extra.newRatio || "?";
        const fgRgb = extra.fg ? extra.fg : null;
        const prop = fgRgb ? "color" : "color";
        return suggestionHTML(
          "Use a higher-contrast colour",
          `The current contrast ratio is <strong>${extra.currentRatio || "?"}:1</strong> (minimum required: <strong>${extra.required || "4.5"}:1</strong>). Change the text colour to <strong style="color:${suggested}">${suggested}</strong> to achieve a <strong>${ratio}:1</strong> ratio.`,
          `/* On ${selector} */\n${prop}: ${suggested};`
        );
      }

      if (key === "NO_TEXT_RESIZE") {
        const style = el ? getComputedStyle(el) : null;
        const pxSize = style ? style.fontSize : "16px";
        const remSize = style ? (parseFloat(style.fontSize) / 16).toFixed(3).replace(/\.?0+$/, "") + "rem" : "1rem";
        return suggestionHTML(
          "Switch from px to rem",
          `The font-size is set in <code>px</code> (${pxSize}), which overrides the user's browser font preference. Use <code>rem</code> instead so text scales correctly.`,
          `/* Instead of: font-size: ${pxSize}; */\n${selector} {\n  font-size: ${remSize}; /* = ${pxSize} at default browser size */\n}`
        );
      }

      if (key === "SKIP_LINK") {
        const firstFocusable = document.querySelector("a,button,[tabindex]");
        const mainId = document.querySelector("main")?.id || "main-content";
        return suggestionHTML(
          "Add a skip link as the first focusable element",
          `Insert a visually-hidden skip link before all other content. It becomes visible on keyboard focus, letting users jump past repetitive navigation.`,
          `<!-- First child of <body> -->\n<a href="#${mainId}" class="skip-link">Skip to main content</a>\n\n<!-- CSS -->\n.skip-link {\n  position: absolute;\n  left: -9999px;\n}\n.skip-link:focus {\n  left: 0;\n  top: 0;\n  z-index: 9999;\n  padding: 8px 16px;\n  background: #005fcc;\n  color: #fff;\n}`
        );
      }

      if (key === "KEYBOARD_INACCESSIBLE") {
        const hasClick = el && (el.onclick || el.getAttribute("onclick"));
        const role = el ? el.getAttribute("role") : "";
        return suggestionHTML(
          "Make this element keyboard-operable",
          `This <code>&lt;${tag}&gt;</code> is interactive but unreachable by keyboard. Either replace it with a native <code>&lt;button&gt;</code>, or add <code>tabindex="0"</code>, a <code>role</code>, and a <code>keydown</code> handler.`,
          `<!-- Option A: use a native button -->\n<button class="${elCls || "your-class"}">${innerText || "Label"}</button>\n\n<!-- Option B: keep the ${tag} -->\n<${tag} role="button" tabindex="0"\n  onclick="handleAction()"\n  onkeydown="if(event.key==='Enter'||event.key===' ')handleAction()">\n  ${innerText || "Label"}\n</${tag}>`
        );
      }

      if (key === "TABINDEX_POSITIVE") {
        const tabVal = el ? el.getAttribute("tabindex") : "2";
        return suggestionHTML(
          "Remove positive tabindex",
          `<code>tabindex="${tabVal}"</code> creates an artificial tab order that confuses keyboard users. Use <code>tabindex="0"</code> to include the element in the natural DOM order, or reorder the DOM itself.`,
          `<!-- Before -->\n<${tag} tabindex="${tabVal}">…</${tag}>\n\n<!-- After -->\n<${tag} tabindex="0">…</${tag}>`
        );
      }

      if (key === "FOCUS_VISIBLE") {
        return suggestionHTML(
          "Restore a visible focus ring",
          `<code>outline: none</code> removes the focus indicator for keyboard users. Replace it with a custom visible style using <code>:focus-visible</code> so it only shows for keyboard (not mouse) focus.`,
          `/* Remove this: */\n${selector}:focus { outline: none; }\n\n/* Add this instead: */\n${selector}:focus-visible {\n  outline: 3px solid #005fcc;\n  outline-offset: 2px;\n  border-radius: 2px;\n}`
        );
      }

      if (key === "AUTOPLAY") {
        return suggestionHTML(
          "Remove autoplay or add a pause control",
          `Autoplaying media disorients screen-reader users and violates WCAG 2.2.2. Remove the <code>autoplay</code> attribute, or add a clearly labelled pause button that is reachable within 3 seconds.`,
          `<!-- Remove autoplay: -->\n<${tag} controls src="${src}"></${tag}>\n\n<!-- Or add a pause button: -->\n<button onclick="document.querySelector('${selector}').pause()">Pause media</button>`
        );
      }

      if (key === "LANG_MISSING") {
        const detected = (document.documentElement.innerText || "").slice(0, 200);
        const likelyLang = /[\u0900-\u097F]/.test(detected) ? "hi"
          : /[\u0600-\u06FF]/.test(detected) ? "ar"
          : /[\u4E00-\u9FFF]/.test(detected) ? "zh"
          : "en";
        return suggestionHTML(
          "Add lang attribute to &lt;html&gt;",
          `The <code>&lt;html&gt;</code> element has no <code>lang</code> attribute. Screen readers need this to select the correct language voice. Based on the page content, the likely language is <strong>${likelyLang}</strong>.`,
          `<html lang="${likelyLang}">`
        );
      }

      if (key === "INPUT_LABEL") {
        const inputType = el ? (el.getAttribute("type") || "text") : "text";
        const inputName = el ? (el.getAttribute("name") || el.getAttribute("placeholder") || inputType) : inputType;
        const labelText = inputName.replace(/[-_]/g, " ").replace(/\b\w/g, c => c.toUpperCase());
        const uniqueId = `field-${inputName.replace(/\s+/g, "-").toLowerCase()}`;
        return suggestionHTML(
          "Associate a &lt;label&gt; with this input",
          `This <code>&lt;input type="${inputType}"&gt;</code> has no accessible label. Use a <code>&lt;label for="…"&gt;</code> linked by matching <code>id</code>, or add <code>aria-label</code> if a visible label is not feasible.`,
          `<!-- Option A: visible label -->\n<label for="${uniqueId}">${labelText}</label>\n<input type="${inputType}" id="${uniqueId}" name="${inputName}">\n\n<!-- Option B: hidden label -->\n<input type="${inputType}" aria-label="${labelText}">`
        );
      }

      if (key === "INPUT_AUTOCOMPLETE") {
        const type = el ? (el.getAttribute("type") || "text") : "text";
        const name = el ? (el.getAttribute("name") || "") : "";
        const acMap = {
          email: "email", tel: "tel", phone: "tel",
          password: "current-password", "new-password": "new-password",
          name: "name", fname: "given-name", lname: "family-name",
          address: "street-address", zip: "postal-code", city: "address-level2",
          country: "country", bday: "bday", url: "url"
        };
        const guessed = acMap[type] || acMap[name.toLowerCase()] || "on";
        return suggestionHTML(
          "Add autocomplete attribute",
          `This <code>&lt;input type="${type}"&gt;</code> collects personal data but lacks <code>autocomplete</code>. This attribute helps users with cognitive disabilities and motor impairments by enabling autofill.`,
          `<input type="${type}" autocomplete="${guessed}"${elId ? ` id="${elId}"` : ""}>`
        );
      }

      if (key === "BUTTON_NAME") {
        const svgTitle = el ? el.querySelector("svg title")?.textContent : "";
        const ariaLabel = svgTitle || innerText || "Describe button action";
        return suggestionHTML(
          "Give this button an accessible name",
          `This button contains only an icon with no text label. Add <code>aria-label</code> describing its action, and mark the icon as hidden from assistive tech with <code>aria-hidden="true"</code>.`,
          `<button aria-label="${ariaLabel}">\n  <svg aria-hidden="true" focusable="false">…</svg>\n</button>`
        );
      }

      if (key === "LINK_TEXT") {
        const href = el ? (el.getAttribute("href") || "#") : "#";
        const hrefLabel = href.replace(/[-_/]/g, " ").replace(/\.\w+$/, "").trim().slice(-40) || "destination";
        return suggestionHTML(
          "Add descriptive text to this link",
          `This <code>&lt;a&gt;</code> has no accessible text, making it meaningless for screen-reader users. Add visible text, or at minimum an <code>aria-label</code> describing where the link goes.`,
          `<!-- Option A: visible text -->\n<a href="${href}">Go to ${esc(hrefLabel)}</a>\n\n<!-- Option B: icon link with label -->\n<a href="${href}" aria-label="${esc(hrefLabel)}">\n  <svg aria-hidden="true">…</svg>\n</a>`
        );
      }

      if (key === "TITLE_MISSING") {
        const h1 = document.querySelector("h1")?.innerText?.trim() || "";
        const domain = window.location.hostname.replace(/^www\./, "");
        const suggested = h1 ? `${h1} — ${domain}` : `Page title — ${domain}`;
        return suggestionHTML(
          "Add a descriptive &lt;title&gt; in &lt;head&gt;",
          `The page has no <code>&lt;title&gt;</code>. Screen readers announce it on load and it appears in browser tabs and bookmarks. Include the page name and site name.`,
          `<head>\n  <title>${esc(suggested)}</title>\n</head>`
        );
      }

      if (key === "MISSING_ROLE") {
        const interactive = ["click", "mousedown", "touchstart"].some(e => el && el.getAttribute("on" + e));
        const role = interactive ? "button" : "region";
        return suggestionHTML(
          "Add an ARIA role",
          `This <code>&lt;${tag}&gt;</code> is used interactively but has no <code>role</code>, so assistive technologies cannot announce its purpose. Add the appropriate role and make it focusable.`,
          `<${tag} role="${role}" tabindex="0"\n  aria-label="${innerText || "Describe purpose"}">\n  ${innerText || "…"}\n</${tag}>`
        );
      }

      if (key === "DUPLICATE_ID") {
        const dupId = el ? el.id : "duplicate-id";
        const allEls = document.querySelectorAll(`#${CSS.escape(dupId)}`);
        return suggestionHTML(
          "Make every id unique on the page",
          `The id <code>"${esc(dupId)}"</code> appears <strong>${allEls.length} times</strong> on this page. ARIA relationships (labelledby, describedby) break when ids are duplicated. Rename each occurrence uniquely.`,
          `<!-- Each id must be unique -->\n<input id="${esc(dupId)}-1">\n<input id="${esc(dupId)}-2">\n\n<!-- Update matching labels/aria refs too -->\n<label for="${esc(dupId)}-1">Field one</label>`
        );
      }

      if (key === "INVALID_ARIA_ROLE") {
        const badRole = el ? el.getAttribute("role") : "unknown";
        return suggestionHTML(
          "Replace with a valid WAI-ARIA role",
          `<code>role="${esc(badRole)}"</code> is not a valid WAI-ARIA role and will be ignored or misread by screen readers. Pick the closest valid role from the list below.`,
          `<!-- Common valid roles: -->\n<!-- button, link, checkbox, radio, textbox -->\n<!-- dialog, alertdialog, navigation, main -->\n<!-- list, listitem, table, row, cell -->\n\n<${tag} role="button" tabindex="0">…</${tag}>`
        );
      }

      if (key === "ARIA_REQUIRED_CHILD") {
        const role = el ? el.getAttribute("role") : "list";
        const childMap = { list: "listitem", listbox: "option", menu: "menuitem", tablist: "tab", tree: "treeitem", grid: "row", table: "row" };
        const required = childMap[role] || "listitem";
        return suggestionHTML(
          `Add required child role="${required}"`,
          `An element with <code>role="${esc(role)}"</code> must have direct children with <code>role="${required}"</code>. Without them, assistive technologies cannot interpret the widget structure.`,
          `<${tag} role="${esc(role)}">\n  <li role="${required}">First item</li>\n  <li role="${required}">Second item</li>\n</${tag}>`
        );
      }

      if (key === "NO_LANDMARK") {
        const hasMain = !!document.querySelector("main, [role='main']");
        const hasNav  = !!document.querySelector("nav, [role='navigation']");
        const hasHeader = !!document.querySelector("header, [role='banner']");
        const missing = [!hasHeader && "header", !hasNav && "nav", !hasMain && "main"].filter(Boolean);
        return suggestionHTML(
          "Add landmark elements",
          `The page is missing key landmark regions: <strong>${missing.join(", ")}</strong>. Screen-reader users rely on landmarks for fast page navigation.`,
          `<body>\n  <header><!-- site logo, top nav --></header>\n\n  <nav aria-label="Main navigation">\n    <!-- nav links -->\n  </nav>\n\n  <main id="main-content">\n    <!-- primary content -->\n  </main>\n\n  <footer><!-- footer links --></footer>\n</body>`
        );
      }

      // Generic fallback
      return suggestionHTML(
        issue.title,
        `Based on the detected element <code>${elSnippet(el) || "&lt;" + tag + "&gt;"}</code>, apply the fix below.`,
        issue.code || "// See WCAG " + issue.wcag + " for detailed guidance."
      );
    }

    function showSmartSuggestion(issue, el, outputEl, btn) {
      if (outputEl.dataset.shown === "1") {
        // Toggle off
        outputEl.innerHTML = "";
        outputEl.dataset.shown = "0";
        btn.textContent = "✨ Show Smart Suggestion";
        return;
      }
      outputEl.innerHTML = generateSmartSuggestion(issue, el);
      outputEl.dataset.shown = "1";
      btn.textContent = "✨ Hide Suggestion";
    }

    function addIssue(key, el, extra) {
      const def = ISSUES[key];
      if (!def) return;
      const idx = issues.length;
      issues.push({ ...def, key, extra: extra || null, el: el || null });
      elementIssueMap.set(idx, el || null);
      if (el) highlight(el, issueColors[def.severity] || "#6b7280", def.fix);
    }

    function checkImages() {

  const processedImages = new Set();

  document.querySelectorAll("img").forEach(img => {

    // ───── Skip invisible images ─────
    const style = window.getComputedStyle(img);

    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      img.width < 5 ||
      img.height < 5
    ) {
      return;
    }

    // ───── Skip decorative ARIA images ─────
    const role = img.getAttribute("role");
    const ariaHidden = img.getAttribute("aria-hidden");

    if (
      role === "presentation" ||
      role === "none" ||
      ariaHidden === "true"
    ) {
      return;
    }

    // ───── Skip decorative/small UI images ─────

    const parentTag =
      img.parentElement?.tagName?.toLowerCase();

    // Use naturalWidth/naturalHeight as fallback for CSS-scaled images
    const imgW = img.naturalWidth  || img.width;
    const imgH = img.naturalHeight || img.height;

    const src =
      (img.src || "").toLowerCase();

    const className =
      (typeof img.className === "string" ? img.className : "").toLowerCase();

    const id =
      (img.id || "").toLowerCase();

    // Also check parent element class/id for social-row context
    const parentClass =
      (typeof img.parentElement?.className === "string"
        ? img.parentElement.className : "").toLowerCase();

    const context =
      src + " " + className + " " + id + " " + parentClass;

    // Skip small images/icons (use natural dimensions to catch CSS-scaled icons)
    if (imgW < 80 || imgH < 80) {
      return;
    }

    // Skip logos/icons/buttons/socials — extended list covers IRCTC social row
    // Use word-boundary regex so short tokens like "li" or "tw" don't
    // accidentally match inside unrelated URL segments (e.g. "public", "twitter-card").
    const decorativeKeywords = [
      // matched as substrings (long enough to be unambiguous)
      "logo", "icon", "sprite", "loader", "tracking", "pixel",
      "placeholder", "avatar", "social", "share",
      "facebook", "twitter", "youtube", "instagram", "linkedin",
      "telegram", "whatsapp", "pinterest", "koo", "snapchat",
      "tumblr", "sharechat", "dailyhunt",
      "button", "arrow", "close",
      "badge", "ribbon"
    ];
    // Short tokens matched only at word boundaries to avoid false positives
    const decorativeShortTokens = /\b(btn|menu|seal|stamp|tag|fb|yt|ig|tw|buzz)\b/;

    if (
      decorativeKeywords.some(k => context.includes(k)) ||
      decorativeShortTokens.test(context)
    ) {
      return;
    }

    // Skip images whose immediate ancestor is an <a> or <button>
    // Also skip images inside <li> elements that are themselves inside
    // a social / share / connect row (covers IRCTC-style social icon lists)
    if (
      parentTag === "button" ||
      parentTag === "a" ||
      (parentTag === "li" &&
        (img.closest("[class*='social']") ||
         img.closest("[class*='share']")  ||
         img.closest("[class*='connect']")))
    ) {
      return;
    }

    // Skip repeated slider/banner ads
    if (
      img.closest(".carousel") ||
      img.closest(".slider")   ||
      img.closest(".swiper")   ||
      img.closest(".slick-slider")
    ) {
      return;
    }

    // ───── Skip decorative filenames ─────
    // (src is already defined above — no duplicate declaration)
    const decorativePatterns = [
      "icon", "logo", "sprite", "loader",
      "tracking", "pixel", "placeholder", "avatar"
    ];

    if (decorativePatterns.some(p => src.includes(p))) {
      return;
    }

    // ───── Prevent duplicate reports ─────
    const identifier = img.src;

    if (processedImages.has(identifier)) {
      return;
    }

    processedImages.add(identifier);

    const alt = img.getAttribute("alt");

    // ───── Missing alt ─────
    if (
  alt === null ||
  (alt.trim() === "" && imgW > 120 && imgH > 120)
) {

      const suggestedAlt = generateAltText(img);
      const stableKey = "img_alt_" + btoa(encodeURIComponent(img.src.slice(-40))).replace(/[^a-z0-9]/gi,"").slice(0,24);

      issues.push({
        key: stableKey,
        principle: "Perceivable",
        severity: "moderate",
        title: "Image missing alt text",
        wcag: "1.1.1",
        why: "Images should include descriptive alt text for screen readers.",
        fix: "Add meaningful alt text describing the image.",
        suggestedAlt,
        el: img
      });
    }

    // ───── Bad alt text ─────
    else if (
      /\.(jpg|jpeg|png|gif|webp)$/i.test(alt) ||
      alt.toLowerCase().includes("img")
    ) {

      const suggestedAlt =
        generateAltText(img);

      issues.push({
        key: "img_alt_bad_" + btoa(encodeURIComponent(img.src.slice(-40))).replace(/[^a-z0-9]/gi,"").slice(0,24),
        principle: "Perceivable",
        severity: "moderate",
        title: "Image alt text is not descriptive",
        wcag: "1.1.1",
        why: "Alt text should meaningfully describe the image.",
        fix: "Replace filename-like alt text with a descriptive sentence.",
        suggestedAlt,
        el: img
      });
    }

  });
}

    function checkMedia() {
      document.querySelectorAll("video").forEach(el => {
        const hasCaptions = [...el.querySelectorAll("track")].some(
          t => t.kind === "captions" || t.kind === "subtitles"
        );
        if (!hasCaptions) addIssue("VIDEO_CAPTIONS", el);
        if (el.hasAttribute("autoplay")) addIssue("AUTOPLAY", el);
      });
      document.querySelectorAll("audio").forEach(audio => {
        if (!isVisible(audio)) return;
        const parent = audio.parentElement;
        const hasTranscript = parent && (
          parent.innerText.toLowerCase().includes("transcript") ||
          [...parent.querySelectorAll("a")].some(a => /transcript/i.test(a.href + a.innerText))
        );
        if (!hasTranscript) addIssue("AUDIO_TRANSCRIPT", audio);
      });
    }

    function checkContrast() {
      const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "META", "HEAD", "HTML", "BODY", "SVG", "NOSCRIPT", "CANVAS"]);
      document.querySelectorAll("*").forEach(el => {
        if (SKIP_TAGS.has(el.tagName)) return;
        if (!isVisible(el)) return;
        const text = visibleText(el);
        if (!text || el.childElementCount > 0) return;
        const style = getComputedStyle(el);
        const fgRaw = parseRGB(style.color);
        if (!fgRaw) return;
        const bgResolved = parseBgColor(el);
        const ratio = getContrastRatio(fgRaw, bgResolved);
        const fontSize = parseFloat(style.fontSize);
        const fontWeight = parseInt(style.fontWeight);
        const isLarge = fontSize >= 18 || (fontSize >= 14 && fontWeight >= 700);
        /*if (ratio < (isLarge ? 3 : 4.5))
          addIssue("COLOR_CONTRAST", el, `ratio ${ratio.toFixed(2)}:1`);*/
        if (ratio < (isLarge ? 3 : 4.5)) {
          const suggestion = suggestAccessibleColor(fgRaw, bgResolved, isLarge);

          const problemText = isLarge
            ? "Contrast is below 3:1 required for large text. Users with low vision may struggle to read it."
            : "Contrast is below 4.5:1 required for normal text. This can make content unreadable for many users.";

          addIssue("COLOR_CONTRAST", el, {
            currentRatio: ratio.toFixed(2),
            required: isLarge ? "3:1" : "4.5:1",
            problem: problemText,
            suggestedColor: suggestion.color,
            newRatio: suggestion.ratio
          });
        }
      });
    }

    function checkTextResize() {
      try {
        [...document.styleSheets].forEach(sheet => {
          try {
            [...sheet.cssRules].forEach(rule => {
              if (rule.style && rule.style.fontSize && rule.style.fontSize.includes("px"))
                if (parseFloat(rule.style.fontSize) < 16) addIssue("NO_TEXT_RESIZE", document.body);
            });
          } catch { }
        });
      } catch { }
    }

    function checkSkipLink() {
      const first = document.body.querySelector("a");
      if (!first || !(first.getAttribute("href") || "").startsWith("#"))
        addIssue("SKIP_LINK", document.body);
    }

    function checkPageTitle() {
      if (!document.title || !document.title.trim())
        addIssue("TITLE_MISSING", document.head || document.body);
    }

    function checkKeyboard() {
      const NATIVE_FOCUSABLE = new Set(["BUTTON", "A", "INPUT", "SELECT", "TEXTAREA", "SUMMARY", "AUDIO", "VIDEO"]);

      document.querySelectorAll("[onclick]").forEach(el => {
        if (!isVisible(el)) return;
        const isNative = NATIVE_FOCUSABLE.has(el.tagName);
        const hasTabindex = el.hasAttribute("tabindex") && parseInt(el.tabIndex) >= 0;
        if (!isNative && !hasTabindex) {
          addIssue("KEYBOARD_INACCESSIBLE", el);
          if (!el.hasAttribute("role")) addIssue("MISSING_ROLE", el);
        }
      });

      const INTERACTIVE_PATTERNS = [
        "div[class*='btn']", "div[class*='button']", "span[class*='btn']",
        "div[class*='clickable']", "div[class*='trigger']", "li[class*='tab']",
        "div[class*='tab']:not([role])", "div[class*='accordion']",
        "div[class*='dropdown']", "div[class*='toggle']"
      ].join(",");
      try {
        document.querySelectorAll(INTERACTIVE_PATTERNS).forEach(el => {
          if (!isVisible(el)) return;
          if (!el.hasAttribute("tabindex") && !NATIVE_FOCUSABLE.has(el.tagName))
            addIssue("KEYBOARD_INACCESSIBLE", el);
        });
      } catch { }

      document.querySelectorAll("[tabindex]").forEach(el => {
        const ti = parseInt(el.getAttribute("tabindex"));
        if (ti > 0) addIssue("TABINDEX_POSITIVE", el, `tabindex="${ti}"`);
      });

      const focusTargets = [
        ...document.querySelectorAll("a[href],button,input,select,textarea,[tabindex='0']")
      ].filter(isVisible).slice(0, 30);

      const testId = "_a11y_focus_probe_" + Date.now();
      const styleTag = document.createElement("style");
      styleTag.id = testId;
      document.head.appendChild(styleTag);

      focusTargets.forEach(el => {
        try {
          let suppressedOutline = false;
          [...document.styleSheets].forEach(sheet => {
            try {
              [...sheet.cssRules].forEach(rule => {
                if (!rule.selectorText) return;
                const sel = rule.selectorText.toLowerCase();
                if ((sel.includes(":focus") || sel.includes(":focus-visible")) &&
                  rule.style && (rule.style.outline === "none" || rule.style.outline === "0" ||
                    rule.style.outlineWidth === "0px"))
                  suppressedOutline = true;
              });
            } catch { }
          });
          if (suppressedOutline) addIssue("FOCUS_VISIBLE", el);
        } catch { }
      });

      document.getElementById(testId) && document.getElementById(testId).remove();
    }

    function checkLang() {
      const html = document.documentElement;
      if (!html.hasAttribute("lang") || !html.getAttribute("lang").trim())
        addIssue("LANG_MISSING", html);
    }

    function checkInputs() {
      const SKIP_TYPES = new Set(["hidden", "submit", "reset", "button", "image", "range", "color", "file"]);
      const PERSONAL_TYPES = new Set(["email", "tel", "url", "text", "password", "number"]);
      const PERSONAL_NAME_RE = /email|phone|tel|name|address|city|zip|postal|pass|birth|card/i;

      document.querySelectorAll("input,select,textarea").forEach(el => {
        if (!isVisible(el)) return;
        const type = (el.type || "").toLowerCase();
        if (el.tagName === "INPUT" && SKIP_TYPES.has(type)) return;
        const hasLabel = (el.labels && el.labels.length > 0) ||
          el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") ||
          el.getAttribute("title") || el.getAttribute("placeholder");
        if (!hasLabel) addIssue("INPUT_LABEL", el);

        if (el.tagName === "INPUT" && PERSONAL_TYPES.has(type || "text")) {
          const fieldName = (el.name || el.id || el.placeholder || "").toLowerCase();
          if (PERSONAL_NAME_RE.test(fieldName)) {
            const ac = el.getAttribute("autocomplete");
            if (!ac || ac === "off") addIssue("INPUT_AUTOCOMPLETE", el, `field: "${el.name || el.id}"`);
          }
        }
      });
    }

    function checkButtons() {
      document.querySelectorAll("button,[role='button']").forEach(el => {
        if (!isVisible(el)) return;
        const named = visibleText(el) || el.getAttribute("aria-label") ||
          el.getAttribute("aria-labelledby") || el.getAttribute("title");
        if (!named) addIssue("BUTTON_NAME", el);
      });
    }

    function checkLinks() {
      document.querySelectorAll("a[href]").forEach(el => {
        if (!isVisible(el)) return;
        const named = visibleText(el) || el.getAttribute("aria-label") ||
          el.getAttribute("aria-labelledby") || el.getAttribute("title");
        if (!named) addIssue("LINK_TEXT", el);
      });
    }

    function checkDuplicateIDs() {
      const seen = new Map();
      document.querySelectorAll("[id]").forEach(el => {
        const id = el.id;
        if (seen.has(id)) {
          addIssue("DUPLICATE_ID", el, `id="${id}"`);
          const first = seen.get(id);
          if (first) { addIssue("DUPLICATE_ID", first, `id="${id}"`); seen.set(id, null); }
        } else { seen.set(id, el); }
      });
    }

    function checkARIA() {
      document.querySelectorAll("[role]").forEach(el => {
        const role = el.getAttribute("role").trim().toLowerCase();
        if (!VALID_ARIA_ROLES.has(role)) addIssue("INVALID_ARIA_ROLE", el, `role="${role}"`);
      });
      Object.entries(ARIA_REQUIRED_CHILDREN).forEach(([parentRole, childRoles]) => {
        document.querySelectorAll(`[role="${parentRole}"]`).forEach(el => {
          if (el.children.length === 0) return;
          const childRoleSet = new Set(
            [...el.querySelectorAll("[role]")].map(c => c.getAttribute("role"))
          );
          if (!childRoles.some(r => childRoleSet.has(r)))
            addIssue("ARIA_REQUIRED_CHILD", el, `role="${parentRole}" needs ${childRoles.join(" or ")}`);
        });
      });
    }

    function checkLandmarks() {
      const hasMain = document.querySelector("main,[role='main']");
      const hasNav = document.querySelector("nav,[role='navigation']");
      if (!hasMain || !hasNav) addIssue("NO_LANDMARK", document.body);
    }

    function runAxe(cb) {
      if (!window.axe) return cb();
      axe.run((err, res) => {
        axeResults = res;
        res.violations.forEach(v => {
          v.nodes.forEach(n => {
            try {
              const el = document.querySelector(n.target[0]);
              if (el) highlight(el, "#7c3aed", v.description);
            } catch { }
          });
        });
        cb();
      });
    }

    function runChecks() {
      issues = [];
      checkImages(); checkMedia(); checkContrast(); checkTextResize();
      checkSkipLink(); checkPageTitle(); checkKeyboard();
      checkLang(); checkInputs(); checkButtons(); checkLinks();
      checkDuplicateIDs(); checkARIA(); checkLandmarks();
    }

    // ─── SCORE ────────────────────────────────────────────────────────────────
    function getScore() {
      let score = 100;
      const seen = new Set();
      issues.forEach(i => {
        if (!seen.has(i.key)) {
          seen.add(i.key);
          score -= i.severity === "critical" ? 10 : 5;
        }
      });
      if (axeResults) score -= new Set(axeResults.violations.map(v => v.id)).size * 5;
      return Math.max(Math.round(score), 5);
    }

    // ─── UI HELPERS ───────────────────────────────────────────────────────────
    function scoreColor(s) {
      if (s >= 80) return "#16a34a";
      if (s >= 60) return "#d97706";
      return "#dc2626";
    }

    function scoreLabel(s) {
      if (s >= 90) return "Excellent";
      if (s >= 80) return "Good";
      if (s >= 60) return "Needs work";
      return "Poor";
    }

    function badge(sev) {
      const cfg = sev === "critical"
        ? { bg: "#fee2e2", color: "#991b1b", text: "Critical" }
        : { bg: "#fef3c7", color: "#92400e", text: "Moderate" };
      return `<span style="font-size:10px;font-weight:700;padding:2px 6px;border-radius:99px;background:${cfg.bg};color:${cfg.color};letter-spacing:0.04em;text-transform:uppercase;flex-shrink:0">${cfg.text}</span>`;
    }

    // ─── RENDER ISSUES WITH HOVER WIRING ─────────────────────────────────────
    function renderIssues() {
      const PRINCIPLES = ["Perceivable", "Operable", "Understandable", "Robust"];
      const byPrinciple = {};
      PRINCIPLES.forEach(p => byPrinciple[p] = []);

      const seen = new Set();
      // Deduplicate by key but keep the FIRST el encountered for that key
      issues.forEach((i, idx) => {
        if (!seen.has(i.key)) {
          seen.add(i.key);
          const bucket = byPrinciple[i.principle] || byPrinciple["Robust"];
          bucket.push({ ...i, issueIdx: idx });
        }
      });

      if (axeResults) {
        axeResults.violations.forEach(v => {
          const key = "axe_" + v.id;
          if (!seen.has(key)) {
            seen.add(key);
            // Try to get the first affected element
            let el = null;
            try { el = document.querySelector(v.nodes[0].target[0]); } catch { }
            byPrinciple["Robust"].push({
              key, principle: "Robust", issueIdx: -1,
              severity: v.impact === "critical" ? "critical" : "moderate",
              title: v.help,
              wcag: v.tags.find(t => /wcag\d/.test(t)) || "axe",
              why: v.description,
              fix: "See axe-core docs for detailed guidance.",
              code: `/* axe rule: ${v.id} */`,
              extra: null, el
            });
          }
        });
      }

      const total = PRINCIPLES.reduce((a, p) => a + byPrinciple[p].length, 0);
      if (!total)
        return `<div style="text-align:center;padding:24px 0;color:#16a34a;font-size:13px;font-weight:500">No issues detected</div>`;

      return PRINCIPLES.map(p => {
        const group = byPrinciple[p];
        if (!group.length) return "";

        return `
          <div style="margin-bottom:4px">
            <div style="padding:10px 0 4px;font-size:10px;font-weight:700;color:#9ca3af;letter-spacing:0.07em;text-transform:uppercase">${p}</div>
            ${group.map(i => {
          const hasEl = i.el && i.el.isConnected;
          const hoverHint = hasEl
            ? `title="Hover to highlight on page · Click to scroll to element"`
            : "";
          const cursorStyle = hasEl ? "cursor:pointer;" : "";
          const hoverBorder = hasEl
            ? `border-left:3px solid ${issueColors[i.severity] || "#9ca3af"};`
            : "";

          return `
              <details
                data-issue-key="${i.key}"
                style="margin-bottom:6px;border-radius:8px;border:1px solid #e5e7eb;${hoverBorder}background:#fff;overflow:hidden;transition:border 0.15s"
                ${hoverHint}
              >
                <summary style="padding:9px 12px;${cursorStyle}display:flex;align-items:center;gap:7px;list-style:none;font-size:12px;font-weight:500;color:#111827;user-select:none">
                  ${badge(i.severity)}
                  <span style="flex:1">${i.title}</span>
                  ${hasEl ? `<span style="font-size:10px;color:#9ca3af" title="Click to jump to element">&#x25CE;</span>` : ""}
                  <span style="font-size:10px;color:#9ca3af;flex-shrink:0">WCAG ${i.wcag}</span>
                </summary>
                <div style="padding:10px 12px;border-top:1px solid #f3f4f6;font-size:12px;color:#4b5563;line-height:1.6">
                  ${hasEl ? `<div style="font-size:11px;color:#6b7280;margin-bottom:6px;padding:4px 8px;background:#f8fafc;border-radius:4px;border:1px solid #e5e7eb">
                    <strong style="color:#374151">Element:</strong>
                    <code style="font-size:10px;margin-left:4px">&lt;${i.el.tagName.toLowerCase()}${i.el.id ? ' id="' + i.el.id + '"' : ""}${i.el.className && typeof i.el.className === "string" ? ' class="' + i.el.className.trim().split(/\s+/).slice(0, 2).join(" ") + '"' : ""}&gt;</code>
                  </div>` : ""}
                  <p style="margin:0 0 6px;color:#374151">${i.why}</p>
                  ${i.suggestedAlt ? `
  <div style="
    margin-top:8px;
    padding:8px;
    background:#eef2ff;
    border-left:4px solid #6366f1;
    border-radius:6px;
    font-size:11px;
    color:#312e81;
    line-height:1.5
  ">
    <strong>Suggested Alt Text:</strong><br>
    ${i.suggestedAlt}
  </div>
` : ""}


                 
          

                  <button data-ai-key="${i.key}" style="margin-top:6px;width:100%;padding:6px 8px;background:linear-gradient(135deg,#6366f1,#8b5cf6);border:none;border-radius:6px;cursor:pointer;font-size:11px;font-weight:700;color:#fff;letter-spacing:0.02em">✨ Ask AI for a specific fix</button>
                  <div data-ai-output="${i.key}" style="margin-top:6px;font-size:12px;color:#374151;line-height:1.6"></div>
                </div>
              </details>`;
        }).join("")}
          </div>
        `;
      }).join("");
    }

    // ─── CREATE UI & WIRE HOVER/CLICK EVENTS ─────────────────────────────────
    function createUI() {
      const score = getScore();
      const color = scoreColor(score);
      const label = scoreLabel(score);

      const critCount = [...new Set(issues.filter(i => i.severity === "critical").map(i => i.key))].length;
      const modCount = [...new Set(issues.filter(i => i.severity === "moderate").map(i => i.key))].length;

      const PRINCIPLES = ["Perceivable", "Operable", "Understandable", "Robust"];
      const PCOLORS = { Perceivable: "#1d4ed8", Operable: "#15803d", Understandable: "#a16207", Robust: "#7e22ce" };

      const principleCount = {};
      const seenKeys = new Set();
      issues.forEach(i => {
        if (!seenKeys.has(i.key)) {
          seenKeys.add(i.key);
          principleCount[i.principle] = (principleCount[i.principle] || 0) + 1;
        }
      });

      const r = 15.9, circ = 2 * Math.PI * r;
      const dash = (score / 100) * circ;

      const panel = document.createElement("div");
      panel.id = "a11y-panel";
      Object.assign(panel.style, {
        position: "fixed", right: "0", top: "0",
        width: "340px", height: "100%",
        background: "#f9fafb", color: "#111827",
        zIndex: "2147483647", overflowY: "auto",
        borderLeft: "1px solid #e5e7eb",
        boxShadow: "-4px 0 20px rgba(0,0,0,0.07)",
        fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif",
        fontSize: "14px", lineHeight: "1.5"
      });

      function generatePDFReport() {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();

        let y = 10;

        const score = getScore();

        // ─── HEADER ─────────────────────────────
        doc.setFont("helvetica", "bold");
        doc.setFontSize(16);
        doc.text("WCAG Accessibility Report", 10, y);

        y += 8;

        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.text(`URL: ${window.location.href}`, 10, y);

        y += 6;
        doc.text(`Score: ${score}/100`, 10, y);

        y += 10;

        // ─── GROUP ISSUES (REMOVE DUPLICATES) ─────────────────────────
        const uniqueIssues = {};
        issues.forEach(i => {
          if (!uniqueIssues[i.key]) {
            uniqueIssues[i.key] = i;
          }
        });

        const grouped = Object.values(uniqueIssues);

        // ─── SUMMARY ───────────────────────────
        const critical = grouped.filter(i => i.severity === "critical").length;
        const moderate = grouped.filter(i => i.severity === "moderate").length;

        doc.setFont("helvetica", "bold");
        doc.text("Summary:", 10, y);

        y += 6;

        doc.setFont("helvetica", "normal");
        doc.text(`Critical Issues: ${critical}`, 10, y);
        y += 5;
        doc.text(`Moderate Issues: ${moderate}`, 10, y);

        y += 10;

        // ─── LIMIT ISSUES (IMPORTANT) ─────────────────────────
        const MAX_ISSUES = 15;   // 🔥 change this if needed
        const selectedIssues = grouped.slice(0, MAX_ISSUES);

        doc.setFont("helvetica", "bold");
        doc.text("Top Issues:", 10, y);

        y += 8;

        // ─── PRINT ISSUES (SHORT FORMAT) ──────────────────────
        selectedIssues.forEach((issue, index) => {
          if (y > 270) {
            doc.addPage();
            y = 10;
          }

          doc.setFont("helvetica", "bold");
          doc.setFontSize(11);
          doc.text(`${index + 1}. ${issue.title}`, 10, y);

          y += 5;

          doc.setFont("helvetica", "normal");
          doc.setFontSize(9);

          doc.text(`WCAG: ${issue.wcag}`, 10, y);
          y += 4;

          doc.text(`Fix: ${issue.fix}`, 10, y, { maxWidth: 180 });

          y += 8;
        });

        // ─── FOOTER NOTE ───────────────────────
        if (y > 260) {
          doc.addPage();
          y = 10;
        }

        y += 5;
        doc.setFontSize(9);
        doc.text(
          "Note: This report shows only top issues. Use the extension panel for full details.",
          10,
          y,
          { maxWidth: 180 }
        );

        doc.save("WCAG_Report.pdf");
      }

      panel.innerHTML = `
        <div style="background:#fff;border-bottom:1px solid #e5e7eb;padding:16px 16px 14px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
  <span style="font-size:10px;font-weight:700;color:#9ca3af;letter-spacing:0.08em">
    WCAG ACCESSIBILITY SCAN
  </span>
  <div style="display:flex;gap:8px;align-items:center">
    <button id="download-report"
      style="background:#2563eb;color:#fff;border:none;padding:5px 10px;
      border-radius:6px;cursor:pointer;font-size:11px">
      Download PDF
    </button>
    <button id="a11y-close"
      style="background:none;border:none;cursor:pointer;padding:4px 6px;
      color:#6b7280;font-size:14px;border-radius:4px">
      ✕
    </button>
  </div>
</div>
            <span style="font-size:10px;font-weight:700;color:#9ca3af;letter-spacing:0.08em">WCAG ACCESSIBILITY SCAN</span>
            <button id="a11y-close" style="background:none;border:none;cursor:pointer;padding:4px 6px;color:#6b7280;font-size:14px;border-radius:4px;line-height:1">&#x2715;</button>
          </div>
          <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px">
            <div style="position:relative;width:60px;height:60px;flex-shrink:0">
              <svg viewBox="0 0 36 36" style="width:60px;height:60px;transform:rotate(-90deg)">
                <circle cx="18" cy="18" r="${r}" fill="none" stroke="#f3f4f6" stroke-width="3"/>
                <circle cx="18" cy="18" r="${r}" fill="none" stroke="${color}" stroke-width="3"
                  stroke-dasharray="${dash.toFixed(1)} ${(circ - dash).toFixed(1)}" stroke-linecap="round"/>
              </svg>
              <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:${color}">${score}</div>
            </div>
            <div>
              <div style="font-size:22px;font-weight:700;color:#111827;line-height:1.1">${score}<span style="font-size:13px;color:#9ca3af;font-weight:400">/100</span></div>
              <div style="font-size:12px;font-weight:600;color:${color};margin:2px 0">${label}</div>
              <div style="font-size:11px;color:#6b7280">
                ${critCount ? `<span style="color:#dc2626">${critCount} critical</span>` : ""}
                ${critCount && modCount ? " &middot; " : ""}
                ${modCount ? `<span style="color:#d97706">${modCount} moderate</span>` : ""}
                ${!critCount && !modCount ? "No issues found" : ""}
              </div>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">
            ${PRINCIPLES.map(p => {
        const count = principleCount[p] || 0;
        const c = count ? PCOLORS[p] : "#9ca3af";
        return `<div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:6px 4px;text-align:center">
                <div style="font-size:15px;font-weight:700;color:${c}">${count}</div>
                <div style="font-size:9px;color:#9ca3af;line-height:1.3">${p}</div>
              </div>`;
      }).join("")}
          </div>
        </div>
        <div style="padding:8px 16px 24px" id="a11y-issues-list">
          ${renderIssues()}
        </div>
      `;

      document.body.appendChild(panel);
      document.getElementById("a11y-close").onclick = () => {
        deactivateHighlight(activeHighlightEl);
        hideFloatingLabel();
        panel.remove();
        animStyle.remove();
        const lbl = document.getElementById("_a11y_float_label");
        if (lbl) lbl.remove();
      };

      // Build a lookup: key → issue with el
      const keyToIssue = {};
      const seen2 = new Set();
      issues.forEach(i => {
        if (!seen2.has(i.key) && i.el) { seen2.add(i.key); keyToIssue[i.key] = i; }
      });
      // Also wire axe issues
      if (axeResults) {
        axeResults.violations.forEach(v => {
          const key = "axe_" + v.id;
          if (!keyToIssue[key]) {
            let el = null;
            try { el = document.querySelector(v.nodes[0].target[0]); } catch { }
            if (el) keyToIssue[key] = { el, title: v.help };
          }
        });
      }

      // Wire hover on each <details> card
      panel.querySelectorAll("details[data-issue-key]").forEach(card => {
        const key = card.getAttribute("data-issue-key");
        const issue = keyToIssue[key];
        if (!issue || !issue.el || !issue.el.isConnected) return;

        card.addEventListener("mouseenter", () => {
          activateHighlight(issue.el, issue.title);
          // Also visually accent the card
          card.style.borderColor = issueColors[issue.severity] || "#f59e0b";
          card.style.boxShadow = "0 0 0 2px " + (issueColors[issue.severity] || "#f59e0b") + "33";
        });

        card.addEventListener("mouseleave", () => {
          deactivateHighlight(issue.el);
          card.style.borderColor = "";
          card.style.boxShadow = "";
        });
      });

      // Wire "Scroll to element" buttons
      panel.querySelectorAll("button[data-scroll-key]").forEach(btn => {
        const key = btn.getAttribute("data-scroll-key");
        const issue = keyToIssue[key];
        if (!issue || !issue.el) return;
        btn.addEventListener("click", (e) => {
          e.stopPropagation(); // don't toggle the <details>
          issue.el.scrollIntoView({ behavior: "smooth", block: "center" });
          activateHighlight(issue.el, issue.title);
          // Flash 3 times then restore
          let count = 0;
          const interval = setInterval(() => {
            issue.el.classList.toggle("_a11y_hover_active");
            count++;
            if (count >= 6) { clearInterval(interval); deactivateHighlight(issue.el); }
          }, 300);
        });
      });
      document.getElementById("a11y-close").onclick = () => panel.remove();
      document.getElementById("download-report").onclick = generatePDFReport;

      // ─── WIRE AI SUGGESTION BUTTONS ───────────────────────────────────────
      // Build issue lookup by key (deduped, first el wins)
      const aiIssueMap = {};
      const aiSeen = new Set();
      issues.forEach(i => {
        if (!aiSeen.has(i.key)) { aiSeen.add(i.key); aiIssueMap[i.key] = i; }
      });

      panel.querySelectorAll("button[data-ai-key]").forEach(btn => {
        const key = btn.getAttribute("data-ai-key");
        const issue = aiIssueMap[key];
        const outputEl = panel.querySelector(`[data-ai-output="${key}"]`);
        if (!issue || !outputEl) return;
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          showSmartSuggestion(issue, issue.el, outputEl, btn);
        });
      });
    }

    // ─── INIT ─────────────────────────────────────────────────────────────────
    runChecks();
    runAxe(createUI);

  })();
}