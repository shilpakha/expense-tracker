// Keeps its original name so entries saved by the earlier expense tracker still load.
const STORAGE_KEY = "expense-tracker";
const CATEGORIES = {
  income: ["Salary", "Business", "Freelance", "Interest", "Rent received", "Gifts", "Refunds", "Other"],
  expense: ["Food", "Transport", "Housing", "Bills", "Shopping", "Health", "Fun", "Other"],
};
const TYPE_NAMES = { income: "Income", expense: "Expense" };

const $ = (id) => document.getElementById(id);
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const monthName = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

let entries = load();
let editingId = null;

// ---------- Storage ----------

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    // Entries saved before income was added have no type, and all of them are expenses.
    return Array.isArray(saved) ? saved.map((e) => ({ type: "expense", ...e })) : [];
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
  entries = next;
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

function totals(list) {
  const income = sum(list.filter((e) => e.type === "income"));
  const expense = sum(list.filter((e) => e.type === "expense"));
  return { income, expense, net: Math.round((income - expense) * 100) / 100 };
}

function visibleEntries() {
  const month = $("filter-month").value;
  // The value is "", "income", "expense", or a type and category such as "income:Salary".
  const [type, category] = $("filter-kind").value.split(":");
  return entries
    .filter((e) => (!month || e.date.startsWith(month))
      && (!type || e.type === type)
      && (!category || e.category === category))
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
  const list = visibleEntries();
  const { income, expense, net } = totals(list);
  $("income").textContent = money.format(income);
  $("expenses").textContent = money.format(expense);
  $("net").textContent = money.format(net);
  $("balance").textContent = money.format(totals(entries).net);
  $("empty").hidden = list.length > 0;
  $("export").disabled = list.length === 0;
  renderMonths();
  renderChart("income", list);
  renderChart("expense", list);
  $("rows").replaceChildren(...list.map(renderRow));
}

function renderRow(entry) {
  const row = element("tr");
  const actions = element("td");
  const edit = element("button", "link", "Edit");
  const remove = element("button", "link danger", "Delete");
  edit.type = remove.type = "button";
  edit.addEventListener("click", () => startEdit(entry));
  remove.addEventListener("click", () => deleteEntry(entry));
  actions.append(edit, remove);
  row.append(
    element("td", "", entry.date),
    element("td", "", TYPE_NAMES[entry.type]),
    element("td", "", entry.category),
    element("td", "", entry.note),
    element("td", "num", (entry.type === "income" ? "+" : "-") + money.format(entry.amount)),
    actions
  );
  return row;
}

function makeBar(type, value, largest) {
  const bar = element("div", `bar ${type}`);
  bar.style.width = `${(value / largest) * 100}%`;
  bar.hidden = value === 0;
  return bar;
}

// One row per month with entries, newest first. The closing balance carries forward.
function renderMonths() {
  const byMonth = new Map();
  for (const e of entries) {
    const month = e.date.slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), e]);
  }

  let balance = 0;
  const months = [...byMonth.keys()].sort().map((month) => {
    const result = totals(byMonth.get(month));
    balance = Math.round((balance + result.net) * 100) / 100;
    return { month, balance, ...result };
  });

  if (months.length === 0) {
    const cell = element("td", "muted", "Add an entry to see your monthly cash flow.");
    cell.colSpan = 6;
    const row = element("tr");
    row.append(cell);
    $("months").replaceChildren(row);
    return;
  }

  const largest = Math.max(...months.flatMap((m) => [m.income, m.expense]));
  $("months").replaceChildren(...months.reverse().map((m) => {
    const row = element("tr");
    const flow = element("td", "flow");
    flow.append(makeBar("income", m.income, largest), makeBar("expense", m.expense, largest));
    row.append(
      element("td", "", monthName.format(new Date(`${m.month}-01T00:00:00Z`))),
      flow,
      ...[m.income, m.expense, m.net, m.balance].map((value) => element("td", "num", money.format(value)))
    );
    return row;
  }));
}

function renderChart(type, list) {
  const rows = CATEGORIES[type]
    .map((name) => ({ name, total: sum(list.filter((e) => e.type === type && e.category === name)) }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);
  const chart = $(`${type}-chart`);

  if (rows.length === 0) {
    chart.replaceChildren(element("p", "muted", `No ${type} to show.`));
    return;
  }

  chart.replaceChildren(...rows.map(({ name, total }) => {
    const row = element("div", "bar-row");
    const track = element("div", "track");
    track.append(makeBar(type, total, rows[0].total));
    row.append(element("span", "", name), track, element("span", "bar-value", money.format(total)));
    return row;
  }));
}

// ---------- Actions ----------

function showAll() {
  $("filter-month").value = "";
  $("filter-kind").value = "";
  render();
}

function fillCategories() {
  $("category").replaceChildren(...CATEGORIES[$("type").value].map((c) => new Option(c, c)));
}

function resetForm() {
  const type = $("type").value; // keep the type, so several entries of one kind are quick to add
  editingId = null;
  $("entry-form").reset();
  $("type").value = type;
  fillCategories();
  $("date").value = today();
  $("form-title").textContent = "Add entry";
  $("submit").textContent = "Add entry";
  $("cancel").hidden = true;
}

function startEdit(entry) {
  editingId = entry.id;
  $("type").value = entry.type;
  fillCategories();
  $("amount").value = entry.amount;
  $("category").value = entry.category;
  $("date").value = entry.date;
  $("note").value = entry.note;
  $("form-title").textContent = "Edit entry";
  $("submit").textContent = "Save changes";
  $("cancel").hidden = false;
  $("amount").focus();
}

function deleteEntry(entry) {
  if (!confirm(`Delete ${entry.category} ${entry.type} of ${money.format(entry.amount)}?`)) return;
  if (!save(entries.filter((e) => e.id !== entry.id))) return;
  if (editingId === entry.id) resetForm();
  render();
}

function submitEntry(event) {
  event.preventDefault();
  const entry = {
    id: editingId ?? newId(),
    type: $("type").value,
    amount: Number($("amount").value),
    category: $("category").value,
    date: $("date").value,
    note: $("note").value.trim(),
  };
  const next = editingId
    ? entries.map((e) => (e.id === editingId ? entry : e))
    : [...entries, entry];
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
  const rows = list.map((e) => [e.date, TYPE_NAMES[e.type], e.category, e.note, e.amount.toFixed(2)]);
  return [["Date", "Type", "Category", "Note", "Amount"], ...rows]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}

function exportCsv() {
  // The leading BOM lets Excel read non-English notes correctly.
  const blob = new Blob(["\uFEFF" + toCsv(visibleEntries())], { type: "text/csv;charset=utf-8" });
  const link = element("a");
  link.href = URL.createObjectURL(blob);
  link.download = `cashflow-${$("filter-month").value || "all"}.csv`;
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
function readEntries(text) {
  const [header = [], ...rows] = parseCsv(text);
  const names = header.map((name) => name.trim().toLowerCase());
  const [date, type, category, note, amount] =
    ["date", "type", "category", "note", "amount"].map((n) => names.indexOf(n));
  if ([date, category, note, amount].includes(-1)) {
    throw new Error("The first row must have the columns Date, Type, Category, Note and Amount.");
  }

  const valid = [];
  const problems = [];
  rows.forEach((row, index) => {
    if (row.every((value) => !value.trim())) return;
    const get = (column) => (row[column] ?? "").trim();
    // Files from the earlier expense tracker have no Type column.
    const kind = type === -1 ? "expense" : get(type).toLowerCase();
    const known = Object.hasOwn(CATEGORIES, kind) ? CATEGORIES[kind] : null;
    const entry = {
      date: get(date),
      type: kind,
      category: known?.find((c) => c.toLowerCase() === get(category).toLowerCase()),
      // Undo the apostrophe that toCsv adds before formula characters.
      note: get(note).replace(/^'(?=[=+\-@])/, "").slice(0, 100),
      amount: Math.round(Number(get(amount)) * 100) / 100,
    };
    let problem = "";
    if (!isRealDate(entry.date)) problem = "date must look like 2026-12-31";
    else if (!known) problem = "type must be Income or Expense";
    else if (!entry.category) problem = `unknown ${kind} category "${get(category)}"`;
    else if (!(entry.amount > 0 && Number.isFinite(entry.amount))) problem = "amount must be a number above 0";
    if (problem) problems.push(`Row ${index + 2}: ${problem}`);
    else valid.push(entry);
  });
  return { valid, problems };
}

// Skips entries already saved. Counting matches keeps genuine repeats,
// such as two identical bus fares on one day.
function withoutDuplicates(list) {
  const key = (e) => JSON.stringify([e.date, e.type, e.category, e.note, e.amount]);
  const saved = new Map();
  for (const e of entries) saved.set(key(e), (saved.get(key(e)) ?? 0) + 1);
  return list.filter((e) => {
    const left = saved.get(key(e)) ?? 0;
    if (left > 0) saved.set(key(e), left - 1);
    return left === 0;
  });
}

async function importCsv(file) {
  const status = $("import-status");
  status.textContent = "";
  try {
    const { valid, problems } = readEntries(await file.text());
    const added = withoutDuplicates(valid);
    if (added.length > 0) {
      if (!save([...entries, ...added.map((e) => ({ id: newId(), ...e }))])) {
        throw new Error("The browser could not save the entries.");
      }
      showAll();
    }
    const lines = [`Added ${added.length}. Already saved: ${valid.length - added.length}. Rows with problems: ${problems.length}.`];
    lines.push(...problems.slice(0, 5));
    if (problems.length > 5) lines.push(`…and ${problems.length - 5} more.`);
    status.textContent = lines.join("\n");
  } catch (error) {
    status.textContent = `Nothing was imported. ${error.message}`;
  }
}

// ---------- Start ----------

$("filter-kind").append(
  new Option("Income and expenses", ""),
  new Option("All income", "income"),
  new Option("All expenses", "expense")
);
for (const [type, names] of Object.entries(CATEGORIES)) {
  const group = element("optgroup");
  group.label = `${TYPE_NAMES[type]} categories`;
  group.append(...names.map((name) => new Option(name, `${type}:${name}`)));
  $("filter-kind").append(group);
}
$("filter-month").value = today().slice(0, 7);

$("entry-form").addEventListener("submit", submitEntry);
$("type").addEventListener("change", fillCategories);
$("cancel").addEventListener("click", resetForm);
$("filter-month").addEventListener("input", render);
$("filter-kind").addEventListener("input", render);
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
