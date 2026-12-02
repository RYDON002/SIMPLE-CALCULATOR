const display = document.getElementById("display");
const statusMsg = document.getElementById("status-msg");
const sciKeys = document.getElementById("scientific-keys");
const modeToggle = document.getElementById("mode-toggle");
const historyList = document.getElementById("history-list");
const historyCount = document.getElementById("history-count");
const currentDateSubtitle = document.getElementById("current-date-subtitle");
const navDrawer = document.getElementById("nav-drawer");
const drawerBackdrop = document.getElementById("drawer-backdrop");
const hamburgerBtn = document.getElementById("hamburger-btn");
const activePageLabel = document.getElementById("active-page-label");

const OPERATORS = ["+", "-", "*", "/"];
const STORAGE_KEY = "hci_calc_history_v1";
const PAGE_TITLES = {
    "Calculator": "Calculator",
    "history-page": "Calculation History",
    "converter-page": "Unit Converter",
    "finance-page": "Tip & Bill Split",
    "accessibility-page": "HCI & Accessibility"
};
const historyEntries = loadSavedHistory();

let isScientific = false;
let currentPageId = "Calculator";
let isDrawerOpen = false;
let selectedTipPercent = 0;
let isLightTheme = false;
let isLargeText = false;
let isSoundEnabled = false;
let audioCtx = null;

/* ==========================================================================
   1. HAMBURGER DRAWER & MULTI-PAGE ROUTER (5 PAGES)
   ========================================================================== */
function openDrawer() {
    isDrawerOpen = true;
    navDrawer.classList.add("open");
    navDrawer.setAttribute("aria-hidden", "false");
    drawerBackdrop.classList.remove("hidden");
    hamburgerBtn.setAttribute("aria-expanded", "true");
}

function closeDrawer() {
    isDrawerOpen = false;
    navDrawer.classList.remove("open");
    navDrawer.setAttribute("aria-hidden", "true");
    drawerBackdrop.classList.add("hidden");
    hamburgerBtn.setAttribute("aria-expanded", "false");
}

function toggleDrawer() {
    if (isDrawerOpen) {
        closeDrawer();
    } else {
        openDrawer();
    }
}

function showPage(pageId) {
    currentPageId = pageId;
    closeDrawer();

    document.querySelectorAll(".app-page").forEach((section) => {
        section.classList.toggle("hidden", section.id !== pageId);
    });

    document.querySelectorAll(".drawer-item").forEach((item) => {
        item.classList.toggle("active", item.dataset.page === pageId);
    });

    activePageLabel.textContent = PAGE_TITLES[pageId] || "Calculator";

    if (pageId === "history-page") {
        const { dateStr } = formatDateStamp();
        currentDateSubtitle.textContent = `Date: ${dateStr}`;
        renderHistory();
    } else if (pageId === "converter-page") {
        runConversion();
    } else if (pageId === "finance-page") {
        calculateSplit();
    }
}

/* ==========================================================================
   2. CORE CALCULATOR & ERROR PREVENTION (ORIGINAL BEHAVIOR PRESERVED)
   ========================================================================== */
function playClickTone() {
    if (!isSoundEnabled) return;
    try {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = 520;
        gain.gain.value = 0.04;
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.04);
    } catch (_) {
        // Ignore audio block if browser restricts autoplay
    }
}

function setStatus(message, isError = false) {
    statusMsg.textContent = message;
    statusMsg.classList.toggle("error", isError);
}

function isOperator(char) {
    return OPERATORS.includes(char);
}

function appendToDisplay(input) {
    playClickTone();
    const current = display.value;
    const lastChar = current.slice(-1);

    if (!current && isOperator(input) && input !== "-") {
        setStatus("Start with a number or '-'", true);
        return;
    }

    if (isOperator(lastChar) && isOperator(input)) {
        setStatus("Cannot repeat operators", true);
        return;
    }

    if (input === ".") {
        const currentToken = current.split(/[+\-*/]/).pop();
        if (currentToken.includes(".")) {
            setStatus("Decimal already used in number", true);
            return;
        }
    }

    display.value += input;
    setStatus("Inputting expression", false);
}

function undoLast() {
    playClickTone();
    if (!display.value) {
        setStatus("Nothing to undo", false);
        return;
    }
    display.value = display.value.slice(0, -1);
    setStatus("Last entry removed", false);
}

function Clear() {
    playClickTone();
    display.value = "";
    setStatus("Cleared", false);
}

function sanitizeAndEvaluate(expr) {
    const cleaned = expr.replace(/\s+/g, "");
    if (!cleaned) {
        return "";
    }
    if (!/^[0-9+\-*/.()]+$/.test(cleaned)) {
        throw new Error("Invalid characters");
    }
    if (/\/0(?![0-9.])/.test(cleaned)) {
        throw new Error("Division by zero");
    }

    const result = Function(`"use strict"; return (${cleaned});`)();
    if (typeof result !== "number" || !Number.isFinite(result)) {
        throw new Error("Math error");
    }
    return Number(result.toFixed(8)).toString();
}

function calculate() {
    playClickTone();
    const expr = display.value.trim();
    if (!expr) {
        setStatus("Enter an expression first", true);
        return;
    }

    try {
        const result = sanitizeAndEvaluate(expr);
        recordHistory(`${expr} = ${result}`);
        display.value = result;
        setStatus("Calculated safely", false);
    } catch (err) {
        display.value = "";
        setStatus(err.message || "Invalid expression", true);
    }
}

function applyUnary(fnName) {
    playClickTone();
    const val = parseFloat(display.value);
    if (Number.isNaN(val)) {
        setStatus("Enter a valid number first", true);
        return;
    }

    let output;
    let label;

    switch (fnName) {
        case "sqrt":
            if (val < 0) {
                setStatus("Square root of negative blocked", true);
                return;
            }
            output = Math.sqrt(val);
            label = `√(${val})`;
            break;
        case "square":
            output = val * val;
            label = `(${val})²`;
            break;
        case "sin":
            output = Math.sin((val * Math.PI) / 180);
            label = `sin(${val}°)`;
            break;
        case "cos":
            output = Math.cos((val * Math.PI) / 180);
            label = `cos(${val}°)`;
            break;
        case "tan":
            if (Math.abs(val % 180) === 90) {
                setStatus("tan(90°) is undefined", true);
                return;
            }
            output = Math.tan((val * Math.PI) / 180);
            label = `tan(${val}°)`;
            break;
        case "log":
            if (val <= 0) {
                setStatus("log10 requires positive number", true);
                return;
            }
            output = Math.log10(val);
            label = `log10(${val})`;
            break;
        case "percent":
            output = val / 100;
            label = `${val}%`;
            break;
        default:
            return;
    }

    const formatted = Number(output.toFixed(8)).toString();
    recordHistory(`${label} = ${formatted}`);
    display.value = formatted;
    setStatus(`Applied ${fnName}`, false);
}

function toggleScientificMode() {
    playClickTone();
    isScientific = !isScientific;
    sciKeys.classList.toggle("hidden", !isScientific);
    modeToggle.textContent = isScientific ? "Scientific: ON" : "Scientific: OFF";
    modeToggle.classList.toggle("mode-on", isScientific);
    modeToggle.classList.toggle("mode-off", !isScientific);
    setStatus(isScientific ? "High-utility mode enabled" : "Basic mode enabled", false);
}

/* ==========================================================================
   3. PAGE 2: PERSISTENT HISTORY, REUSE & EXPORT
   ========================================================================== */
function loadSavedHistory() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch (_) {
        return [];
    }
}

function saveHistoryToStorage() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(historyEntries));
    } catch (_) {
        // Ignore storage quota errors
    }
}

function formatDateStamp(now = new Date()) {
    const dateStr = now.toLocaleDateString(undefined, {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric"
    });
    const timeStr = now.toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit"
    });
    return { dateStr, timeStr };
}

function recordHistory(entry) {
    const { dateStr, timeStr } = formatDateStamp();
    historyEntries.unshift({
        expression: entry,
        date: dateStr,
        time: timeStr
    });
    saveHistoryToStorage();
    renderHistory();
}

function renderHistory() {
    historyList.innerHTML = "";
    historyCount.textContent = `${historyEntries.length} ${historyEntries.length === 1 ? "entry" : "entries"}`;

    if (!historyEntries.length) {
        const emptyLi = document.createElement("li");
        emptyLi.className = "history-empty";
        emptyLi.textContent = "No calculations recorded yet.";
        historyList.appendChild(emptyLi);
        return;
    }

    historyEntries.forEach((item) => {
        const li = document.createElement("li");
        li.className = "history-item";
        li.title = "Click to reuse result in calculator";

        const exprSpan = document.createElement("span");
        exprSpan.className = "history-expr";
        exprSpan.textContent = item.expression;

        const metaDiv = document.createElement("div");
        metaDiv.className = "history-meta";

        const dateSpan = document.createElement("span");
        dateSpan.className = "history-date";
        dateSpan.textContent = item.date;

        const timeSpan = document.createElement("span");
        timeSpan.textContent = item.time;

        metaDiv.appendChild(dateSpan);
        metaDiv.appendChild(timeSpan);

        li.appendChild(exprSpan);
        li.appendChild(metaDiv);

        li.onclick = () => {
            const resultPart = item.expression.split("=").pop().trim();
            display.value = resultPart;
            showPage("Calculator");
            setStatus("Reused from history", false);
        };

        historyList.appendChild(li);
    });
}

function clearHistory() {
    if (!historyEntries.length) {
        setStatus("History is already empty", false);
        return;
    }
    const confirmed = window.confirm("Clear all calculation history?");
    if (confirmed) {
        historyEntries.length = 0;
        saveHistoryToStorage();
        renderHistory();
        setStatus("History cleared", false);
    }
}

function exportHistory() {
    if (!historyEntries.length) {
        window.alert("No history entries to export yet.");
        return;
    }
    const lines = historyEntries.map((item) => `[${item.date} ${item.time}] ${item.expression}`);
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "calculator-history.txt";
    link.click();
    URL.revokeObjectURL(url);
}

/* ==========================================================================
   4. PAGE 3: UNIT CONVERTER
   ========================================================================== */
const UNIT_RATES = {
    length: {
        m: { label: "Meters (m)", factor: 1 },
        km: { label: "Kilometers (km)", factor: 1000 },
        cm: { label: "Centimeters (cm)", factor: 0.01 },
        ft: { label: "Feet (ft)", factor: 0.3048 },
        in: { label: "Inches (in)", factor: 0.0254 }
    },
    mass: {
        kg: { label: "Kilograms (kg)", factor: 1 },
        g: { label: "Grams (g)", factor: 0.001 },
        lb: { label: "Pounds (lb)", factor: 0.45359237 },
        oz: { label: "Ounces (oz)", factor: 0.0283495 }
    },
    data: {
        MB: { label: "Megabytes (MB)", factor: 1 },
        KB: { label: "Kilobytes (KB)", factor: 1 / 1024 },
        GB: { label: "Gigabytes (GB)", factor: 1024 },
        TB: { label: "Terabytes (TB)", factor: 1024 * 1024 }
    },
    temp: {
        C: { label: "Celsius (°C)" },
        F: { label: "Fahrenheit (°F)" },
        K: { label: "Kelvin (K)" }
    }
};

function populateConverterUnits() {
    const category = document.getElementById("conv-category").value;
    const fromSelect = document.getElementById("conv-from");
    const toSelect = document.getElementById("conv-to");
    const units = UNIT_RATES[category];
    const keys = Object.keys(units);

    fromSelect.innerHTML = "";
    toSelect.innerHTML = "";

    keys.forEach((key) => {
        fromSelect.add(new Option(units[key].label, key));
        toSelect.add(new Option(units[key].label, key));
    });

    if (keys.length > 1) {
        toSelect.selectedIndex = 1;
    }
    runConversion();
}

function runConversion() {
    const category = document.getElementById("conv-category").value;
    const val = parseFloat(document.getElementById("conv-input").value);
    const fromUnit = document.getElementById("conv-from").value;
    const toUnit = document.getElementById("conv-to").value;
    const resultEl = document.getElementById("conv-result-value");
    const noteEl = document.getElementById("conv-result-formula");

    if (Number.isNaN(val)) {
        resultEl.textContent = "0";
        noteEl.textContent = "Enter a valid number above";
        return;
    }

    let converted = 0;
    if (category === "temp") {
        let celsius = val;
        if (fromUnit === "F") celsius = (val - 32) * (5 / 9);
        if (fromUnit === "K") celsius = val - 273.15;

        if (toUnit === "C") converted = celsius;
        if (toUnit === "F") converted = celsius * (9 / 5) + 32;
        if (toUnit === "K") converted = celsius + 273.15;
    } else {
        const baseValue = val * UNIT_RATES[category][fromUnit].factor;
        converted = baseValue / UNIT_RATES[category][toUnit].factor;
    }

    const formatted = Number(converted.toFixed(6)).toString();
    resultEl.textContent = formatted;
    noteEl.textContent = `${val} ${fromUnit} = ${formatted} ${toUnit}`;
}

function swapConverterUnits() {
    const fromSelect = document.getElementById("conv-from");
    const toSelect = document.getElementById("conv-to");
    const temp = fromSelect.value;
    fromSelect.value = toSelect.value;
    toSelect.value = temp;
    runConversion();
}

function sendConverterToCalc() {
    const result = document.getElementById("conv-result-value").textContent;
    const note = document.getElementById("conv-result-formula").textContent;
    display.value = result;
    recordHistory(`Convert: ${note}`);
    showPage("Calculator");
    setStatus("Imported converted value", false);
}

/* ==========================================================================
   5. PAGE 4: TIP & BILL SPLIT UTILITY
   ========================================================================== */
function setTipPreset(percent) {
    selectedTipPercent = percent;
    document.querySelectorAll(".preset-btn").forEach((btn) => {
        btn.classList.toggle("active", Number(btn.dataset.tip) === percent);
    });
    calculateSplit();
}

function calculateSplit() {
    const bill = Math.max(0, parseFloat(document.getElementById("bill-amount").value) || 0);
    const people = Math.max(1, parseInt(document.getElementById("split-people").value, 10) || 1);

    const tipAmount = bill * (selectedTipPercent / 100);
    const totalBill = bill + tipAmount;
    const perPerson = totalBill / people;

    document.getElementById("tip-output").textContent = tipAmount.toFixed(2);
    document.getElementById("total-bill-output").textContent = totalBill.toFixed(2);
    document.getElementById("per-person-output").textContent = perPerson.toFixed(2);
}

function sendSplitToCalc() {
    const perPerson = Number(document.getElementById("per-person-output").textContent).toString();
    display.value = perPerson;
    recordHistory(`Split (${selectedTipPercent}% tip) = ${perPerson}`);
    showPage("Calculator");
    setStatus("Imported split amount", false);
}

/* ==========================================================================
   6. PAGE 5: HCI ACCESSIBILITY & USER CONTROLS
   ========================================================================== */
function toggleTheme() {
    isLightTheme = !isLightTheme;
    document.body.classList.toggle("light-theme", isLightTheme);
    document.getElementById("theme-toggle-btn").textContent = isLightTheme ? "Light Mode" : "Dark Mode";
}

function toggleLargeText() {
    isLargeText = !isLargeText;
    document.documentElement.classList.toggle("large-scale", isLargeText);
    document.getElementById("scale-toggle-btn").textContent = isLargeText ? "Large (112%)" : "Normal (100%)";
}

function toggleSound() {
    isSoundEnabled = !isSoundEnabled;
    document.getElementById("sound-toggle-btn").textContent = isSoundEnabled ? "Sound: ON" : "Sound: OFF";
    if (isSoundEnabled) playClickTone();
}

/* ==========================================================================
   7. KEYBOARD NAVIGATION SUPPORT
   ========================================================================== */
document.addEventListener("keydown", (event) => {
    if (isDrawerOpen) {
        if (event.key === "Escape") {
            closeDrawer();
        }
        return;
    }

    if (currentPageId !== "Calculator") {
        if (event.key === "Escape") {
            showPage("Calculator");
        }
        return;
    }

    if (/^[0-9+\-*/.]$/.test(event.key)) {
        appendToDisplay(event.key);
    } else if (event.key === "Enter") {
        event.preventDefault();
        calculate();
    } else if (event.key === "Backspace") {
        undoLast();
    } else if (event.key === "Escape") {
        Clear();
    }
});

/* Initial Boot */
populateConverterUnits();
calculateSplit();
renderHistory();