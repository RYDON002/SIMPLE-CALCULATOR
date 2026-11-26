const calculatorEl = document.getElementById("Calculator");
const historyPageEl = document.getElementById("history-page");
const display = document.getElementById("display");
const statusMsg = document.getElementById("status-msg");
const sciKeys = document.getElementById("scientific-keys");
const modeToggle = document.getElementById("mode-toggle");
const historyList = document.getElementById("history-list");
const historyCount = document.getElementById("history-count");
const currentDateSubtitle = document.getElementById("current-date-subtitle");

const OPERATORS = ["+", "-", "*", "/"];
const historyEntries = [];
let isScientific = false;

function setStatus(message, isError = false) {
    statusMsg.textContent = message;
    statusMsg.classList.toggle("error", isError);
}

function isOperator(char) {
    return OPERATORS.includes(char);
}

function appendToDisplay(input) {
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
    if (!display.value) {
        setStatus("Nothing to undo", false);
        return;
    }
    display.value = display.value.slice(0, -1);
    setStatus("Last entry removed", false);
}

function Clear() {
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
    isScientific = !isScientific;
    sciKeys.classList.toggle("hidden", !isScientific);
    modeToggle.textContent = isScientific ? "Scientific: ON" : "Scientific: OFF";
    modeToggle.classList.toggle("mode-on", isScientific);
    modeToggle.classList.toggle("mode-off", !isScientific);
    setStatus(isScientific ? "High-utility mode enabled" : "Basic mode enabled", false);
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
            closeHistoryPage();
            setStatus("Reused from history", false);
        };

        historyList.appendChild(li);
    });
}

function openHistoryPage() {
    const { dateStr } = formatDateStamp();
    currentDateSubtitle.textContent = `Date: ${dateStr}`;
    renderHistory();
    calculatorEl.classList.add("hidden");
    historyPageEl.classList.remove("hidden");
}

function closeHistoryPage() {
    historyPageEl.classList.add("hidden");
    calculatorEl.classList.remove("hidden");
}

function clearHistory() {
    if (!historyEntries.length) {
        setStatus("History is already empty", false);
        return;
    }
    const confirmed = window.confirm("Clear all session calculation history?");
    if (confirmed) {
        historyEntries.length = 0;
        renderHistory();
        setStatus("History cleared", false);
    }
}

document.addEventListener("keydown", (event) => {
    if (!historyPageEl.classList.contains("hidden")) {
        if (event.key === "Escape") {
            closeHistoryPage();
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

renderHistory();