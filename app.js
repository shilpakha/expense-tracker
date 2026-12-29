const STORAGE_KEY = "expense-tracker";
const CATEGORIES = ["Food", "Transport", "Housing", "Bills", "Shopping", "Health", "Fun", "Other"];

const $ = (id) => document.getElementById(id);
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

let expenses = load();
let editingId = null;

// ---------- Storage ----------

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

// Returns false if the browser refuses to store data (for example, storage is full).
function save(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    showError("Could not save. Your browser's storage is full or blocked.");
    return false;
  }
  expenses = next;
  showError("");
  return true;
}

// ---------- Helpers ----------

// Local date as YYYY-MM-DD (toISOString would give the UTC date).
function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function showError(message) {
  $("error").textContent = message;
  $("error").hidden = !message;
}

// Add up in paise so decimals do not drift.
function sum(list) {
  return list.reduce((total, e) => total + Math.round(e.amount * 100), 0) / 100;
}

function visibleExpenses() {
  const month = $("filter-month").value;
  const category = $("filter-category").value;
  return expenses
    .filter((e) => (!month || e.date.startsWith(month)) && (!category || e.category === category))
    .sort((a, b) => b.date.localeCompare(a.date));
}

// textContent keeps user-entered notes from being treated as HTML.
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// ---------- Rendering ----------

function render() {
  const list = visibleExpenses();
  $("total").textContent = money.format(sum(list));
  $("empty").hidden = list.length > 0;
  $("export").disabled = list.length === 0;
  renderChart(list);
  $("rows").replaceChildren(...list.map(renderRow));
}

function renderRow(expense) {
  const row = element("tr");
  const actions = element("td");
  const edit = element("button", "link", "Edit");
  const remove = element("button", "link danger", "Delete");
  edit.type = remove.type = "button";
  edit.addEventListener("click", () => startEdit(expense));
  remove.addEventListener("click", () => deleteExpense(expense));
  actions.append(edit, remove);
  row.append(
    element("td", "", expense.date),
    element("td", "", expense.category),
    element("td", "", expense.note),
    element("td", "num", money.format(expense.amount)),
    actions
  );
  return row;
}

function renderChart(list) {
  const totals = CATEGORIES
    .map((name) => ({ name, total: sum(list.filter((e) => e.category === name)) }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);

  if (totals.length === 0) {
    $("chart").replaceChildren(element("p", "muted", "Add an expense to see the chart."));
    return;
  }

  $("chart").replaceChildren(...totals.map(({ name, total }) => {
    const row = element("div", "bar-row");
    const track = element("div", "track");
    const bar = element("div", "bar");
    bar.style.width = `${(total / totals[0].total) * 100}%`;
    track.append(bar);
    row.append(element("span", "", name), track, element("span", "bar-value", money.format(total)));
    return row;
  }));
}

// ---------- Actions ----------

function showAll() {
  $("filter-month").value = "";
  $("filter-category").value = "";
  render();
}

function resetForm() {
  editingId = null;
  $("expense-form").reset();
  $("date").value = today();
  $("form-title").textContent = "Add expense";
  $("submit").textContent = "Add expense";
  $("cancel").hidden = true;
}

function startEdit(expense) {
  editingId = expense.id;
  $("amount").value = expense.amount;
  $("category").value = expense.category;
  $("date").value = expense.date;
  $("note").value = expense.note;
  $("form-title").textContent = "Edit expense";
  $("submit").textContent = "Save changes";
  $("cancel").hidden = false;
  $("amount").focus();
}

function deleteExpense(expense) {
  if (!confirm(`Delete ${expense.category} expense of ${money.format(expense.amount)}?`)) return;
  if (!save(expenses.filter((e) => e.id !== expense.id))) return;
  if (editingId === expense.id) resetForm();
  render();
}

function submitExpense(event) {
  event.preventDefault();
  const entry = {
    id: editingId ?? newId(),
    amount: Number($("amount").value),
    category: $("category").value,
    date: $("date").value,
    note: $("note").value.trim(),
  };
  const next = editingId
    ? expenses.map((e) => (e.id === editingId ? entry : e))
    : [...expenses, entry];
  if (!save(next)) return;
  resetForm();
  render();
}

function toCsv(list) {
  const cell = (value) => {
    let text = String(value);
    // Stop spreadsheets from running a note such as "=1+1" as a formula.
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  const rows = list.map((e) => [e.date, e.category, e.note, e.amount.toFixed(2)]);
  return [["Date", "Category", "Note", "Amount"], ...rows]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}

function exportCsv() {
  // The leading BOM lets Excel read non-English notes correctly.
  const blob = new Blob(["\uFEFF" + toCsv(visibleExpenses())], { type: "text/csv;charset=utf-8" });
  const link = element("a");
  link.href = URL.createObjectURL(blob);
  link.download = `expenses-${$("filter-month").value || "all"}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// ---------- CSV import ----------

// Splits CSV text into rows of cells, allowing commas, quotes and line breaks inside quotes.
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const endCell = () => { row.push(cell); cell = ""; };
  const endRow = () => { endCell(); rows.push(row); row = []; };

  text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ",") endCell();
    else if (char === "\n") endRow();
    else cell += char;
  }
  if (quoted) throw new Error("The file has an unclosed quote, so it may be incomplete.");
  if (cell || row.length) endRow();
  return rows;
}

function isRealDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

// Turns CSV text into valid entries, plus a message for each row that cannot be used.
function readExpenses(text) {
  const [header = [], ...rows] = parseCsv(text);
  const names = header.map((name) => name.trim().toLowerCase());
  const [date, category, note, amount] = ["date", "category", "note", "amount"].map((n) => names.indexOf(n));
  if ([date, category, note, amount].includes(-1)) {
    throw new Error("The first row must have the columns Date, Category, Note and Amount.");
  }

  const entries = [];
  const problems = [];
  rows.forEach((row, index) => {
    if (row.every((value) => !value.trim())) return;
    const get = (column) => (row[column] ?? "").trim();
    const entry = {
      date: get(date),
      category: CATEGORIES.find((c) => c.toLowerCase() === get(category).toLowerCase()),
      // Undo the apostrophe that toCsv adds before formula characters.
      note: get(note).replace(/^'(?=[=+\-@])/, "").slice(0, 100),
      amount: Math.round(Number(get(amount)) * 100) / 100,
    };
    let problem = "";
    if (!isRealDate(entry.date)) problem = "date must look like 2026-12-31";
    else if (!entry.category) problem = `unknown category "${get(category)}"`;
    else if (!(entry.amount > 0 && Number.isFinite(entry.amount))) problem = "amount must be a number above 0";
    if (problem) problems.push(`Row ${index + 2}: ${problem}`);
    else entries.push(entry);
  });
  return { entries, problems };
}

// Skips entries already saved. Counting matches keeps genuine repeats,
// such as two identical bus fares on one day.
function withoutDuplicates(entries) {
  const key = (e) => JSON.stringify([e.date, e.category, e.note, e.amount]);
  const saved = new Map();
  for (const e of expenses) saved.set(key(e), (saved.get(key(e)) ?? 0) + 1);
  return entries.filter((e) => {
    const left = saved.get(key(e)) ?? 0;
    if (left > 0) saved.set(key(e), left - 1);
    return left === 0;
  });
}

async function importCsv(file) {
  const status = $("import-status");
  status.textContent = "";
  try {
    const { entries, problems } = readExpenses(await file.text());
    const added = withoutDuplicates(entries);
    if (added.length > 0) {
      if (!save([...expenses, ...added.map((e) => ({ id: newId(), ...e }))])) {
        throw new Error("The browser could not save the expenses.");
      }
      showAll();
    }
    const lines = [`Added ${added.length}. Already saved: ${entries.length - added.length}. Rows with problems: ${problems.length}.`];
    lines.push(...problems.slice(0, 5));
    if (problems.length > 5) lines.push(`…and ${problems.length - 5} more.`);
    status.textContent = lines.join("\n");
  } catch (error) {
    status.textContent = `Nothing was imported. ${error.message}`;
  }
}

// ---------- Start ----------

$("category").append(...CATEGORIES.map((c) => new Option(c, c)));
$("filter-category").append(new Option("All categories", ""), ...CATEGORIES.map((c) => new Option(c, c)));
$("filter-month").value = today().slice(0, 7);

$("expense-form").addEventListener("submit", submitExpense);
$("cancel").addEventListener("click", resetForm);
$("filter-month").addEventListener("input", render);
$("filter-category").addEventListener("input", render);
$("clear-filters").addEventListener("click", showAll);
$("export").addEventListener("click", exportCsv);
$("import").addEventListener("click", () => $("import-file").click());
$("import-file").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (file) await importCsv(file);
  event.target.value = ""; // lets the same file be chosen again
});

resetForm();
render();
