// Keeps its original name so entries saved by the earlier expense tracker still load.
const STORAGE_KEY = "expense-tracker";
const CATEGORY_KEY = "expense-tracker-categories";
const MAX_CATEGORY_LENGTH = 30;
// Built-in categories. People can add their own in the app.
const CATEGORIES = {
  income: ["Salary", "Business", "Freelance", "Interest", "Rent received", "Gifts", "Refunds", "Other"],
  expense: ["Food", "Transport", "Housing", "Bills", "Shopping", "Health", "Fun", "Other"],
};
const TYPE_NAMES = { income: "Income", expense: "Expense" };

const $ = (id) => document.getElementById(id);
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const monthName = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

let entries = load();
let customCategories = loadCustomCategories();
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

function loadCustomCategories() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(CATEGORY_KEY));
  } catch {
    // Unreadable data is treated as no custom categories.
  }
  const names = (type) => (Array.isArray(saved?.[type]) ? saved[type] : []);
  return { income: names("income"), expense: names("expense") };
}

function saveCustomCategories(next) {
  try {
    localStorage.setItem(CATEGORY_KEY, JSON.stringify(next));
  } catch {
    $("category-status").textContent = "Could not save. Your browser's storage is full or blocked.";
    return false;
  }
  customCategories = next;
  return true;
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

// The financial year runs from April to March and is identified by the year it starts in.
function financialYear(date) {
  const year = Number(date.slice(0, 4));
  return Number(date.slice(5, 7)) >= 4 ? year : year - 1;
}

// 2025 becomes "2025-26".
function yearLabel(year) {
  return `${year}-${String((year + 1) % 100).padStart(2, "0")}`;
}

function monthLabel(month) {
  return monthName.format(new Date(`${month}-01T00:00:00Z`));
}

// The 12 months of a financial year as YYYY-MM, from April to March.
function monthsOf(year) {
  return Array.from({ length: 12 }, (_, i) => {
    const month = String(((i + 3) % 12) + 1).padStart(2, "0");
    return `${i < 9 ? year : year + 1}-${month}`;
  });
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

// Built-in, added and imported categories, with "Other" last.
function categoryNames(type) {
  const used = entries.filter((e) => e.type === type).map((e) => e.category);
  const names = new Set([...CATEGORIES[type], ...customCategories[type], ...used]);
  names.delete("Other");
  return [...names, "Other"];
}

function findCategory(names, name) {
  return names.find((n) => n.toLowerCase() === name.toLowerCase());
}

function cleanName(text) {
  return text.trim().replace(/\s+/g, " ");
}

function visibleEntries() {
  const year = $("filter-year").value;
  const month = $("filter-month").value;
  // The value is "", "income", "expense", or a type and category such as "income:Salary".
  const [type, ...rest] = $("filter-kind").value.split(":");
  const category = rest.join(":"); // a category name may contain a colon
  return entries
    .filter((e) => (!year || financialYear(e.date) === Number(year))
      && (!month || e.date.startsWith(month))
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
  fillCategories($("category").value);
  fillFilter();
  fillPeriodFilters();
  renderCustomCategories();
  const list = visibleEntries();
  const { income, expense, net } = totals(list);
  $("income").textContent = money.format(income);
  $("expenses").textContent = money.format(expense);
  $("net").textContent = money.format(net);
  $("balance").textContent = money.format(totals(entries).net);
  $("empty").hidden = list.length > 0;
  $("export").disabled = list.length === 0;
  renderPeriods();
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

// For one financial year: a row per month, starting from the balance carried forward.
// For all years: a row per financial year. Only periods with entries are listed.
function renderPeriods() {
  const year = $("filter-year").value === "" ? null : Number($("filter-year").value);
  const list = year === null ? entries : entries.filter((e) => financialYear(e.date) === year);
  const opening = year === null ? 0 : totals(entries.filter((e) => financialYear(e.date) < year)).net;
  const keyOf = (e) => (year === null ? String(financialYear(e.date)) : e.date.slice(0, 7));

  $("periods-head").textContent = year === null ? "Year" : "Month";
  $("periods-title").textContent = year === null
    ? "Cash flow by financial year"
    : `Cash flow for ${yearLabel(year)}`;
  $("periods-note").textContent = year === null
    ? "Each year runs from April to March. The Show filter does not change this table."
    : `April ${year} to March ${year + 1}. Opening balance: ${money.format(opening)}. The Month and Show filters do not change this table.`;

  if (list.length === 0) {
    const cell = element("td", "muted", year === null ? "Add an entry to see your cash flow." : "No entries in this financial year.");
    cell.colSpan = 6;
    const row = element("tr");
    row.append(cell);
    $("periods").replaceChildren(row);
    return;
  }

  const groups = new Map();
  for (const e of list) groups.set(keyOf(e), [...(groups.get(keyOf(e)) ?? []), e]);

  let balance = opening;
  const periods = [...groups.keys()].sort().map((key) => {
    const result = totals(groups.get(key));
    balance = Math.round((balance + result.net) * 100) / 100;
    return { label: year === null ? yearLabel(Number(key)) : monthLabel(key), balance, ...result };
  });

  const largest = Math.max(...periods.flatMap((p) => [p.income, p.expense]));
  const total = periodRow({ label: "Total", balance, ...totals(list) });
  total.className = "total-row";
  $("periods").replaceChildren(...periods.map((p) => periodRow(p, largest)), total);
}

// Draws bars only when given the largest value to scale them against.
function periodRow({ label, income, expense, net, balance }, largest) {
  const row = element("tr");
  const flow = element("td", "flow");
  if (largest) flow.append(makeBar("income", income, largest), makeBar("expense", expense, largest));
  row.append(
    element("td", "", label),
    flow,
    ...[["Income", income], ["Expenses", expense], ["Net", net], ["Closing balance", balance]]
      .map(([name, value]) => {
        const cell = element("td", "num", money.format(value));
        cell.dataset.label = name; // shown on phones, where the column headings are hidden
        return cell;
      })
  );
  return row;
}

function renderChart(type, list) {
  const totalsByName = categoryNames(type)
    .map((name) => ({ name, total: sum(list.filter((e) => e.type === type && e.category === name)) }));
  drawBars($(`${type}-chart`), totalsByName, type, `No ${type} to show.`);
}

// Draws one labelled bar for each total above zero, largest first.
function drawBars(chart, totalsByName, barClass, emptyText) {
  const rows = totalsByName.filter((c) => c.total > 0).sort((a, b) => b.total - a.total);
  if (rows.length === 0) {
    chart.replaceChildren(element("p", "muted", emptyText));
    return;
  }

  chart.replaceChildren(...rows.map(({ name, total }) => {
    const row = element("div", "bar-row");
    const track = element("div", "track");
    track.append(makeBar(barClass, total, rows[0].total));
    row.append(element("span", "", name), track, element("span", "bar-value", money.format(total)));
    return row;
  }));
}

// ---------- Actions ----------

function showAll() {
  $("filter-year").value = "";
  $("filter-month").value = "";
  $("filter-kind").value = "";
  render();
}

// Rebuilds the category list, keeping the given category selected if it is available.
function fillCategories(selected) {
  const names = categoryNames($("type").value);
  $("category").replaceChildren(...names.map((c) => new Option(c, c)));
  $("category").value = names.includes(selected) ? selected : names[0];
}

function fillFilter() {
  const groups = Object.keys(CATEGORIES).map((type) => {
    const group = element("optgroup");
    group.label = `${TYPE_NAMES[type]} categories`;
    group.append(...categoryNames(type).map((name) => new Option(name, `${type}:${name}`)));
    return group;
  });
  refill($("filter-kind"), [
    new Option("All entries", ""),
    new Option("All income", "income"),
    new Option("All expenses", "expense"),
    ...groups,
  ]);
}

// Lists the current financial year and every year that has entries, newest first.
function fillPeriodFilters() {
  const years = new Set([financialYear(today()), ...entries.map((e) => financialYear(e.date))]);
  const labels = [...years].sort((a, b) => b - a).map((y) => new Option(yearLabel(y), y));
  refill($("filter-year"), [new Option("All years", ""), ...labels]);

  const year = $("filter-year").value;
  const months = year ? monthsOf(Number(year)).map((m) => new Option(monthLabel(m), m)) : [];
  refill($("filter-month"), [new Option("All months", ""), ...months]);
  $("filter-month").disabled = !year;
}

// Replaces the options, keeping the selection if it still exists. Otherwise shows everything.
function refill(select, options) {
  const selected = select.value;
  select.replaceChildren(...options);
  select.value = selected;
  if (select.selectedIndex === -1) select.value = "";
}

// Makes sure an entry that was just saved is not hidden by the year or month filter.
function showPeriodOf(date) {
  const year = String(financialYear(date));
  fillPeriodFilters();
  if ($("filter-year").value && $("filter-year").value !== year) $("filter-year").value = year;
  if (!date.startsWith($("filter-month").value)) $("filter-month").value = "";
}

function renderCustomCategories() {
  const items = Object.keys(CATEGORIES).flatMap((type) => customCategories[type].map((name) => {
    const item = element("li");
    item.append(element("span", "", `${name} (${type})`));
    if (entries.some((e) => e.type === type && e.category === name)) {
      item.append(element("span", "muted", "In use"));
    } else {
      const remove = element("button", "link danger", "Remove");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${name}`);
      remove.addEventListener("click", () => removeCategory(type, name));
      item.append(remove);
    }
    return item;
  }));
  $("custom-categories").replaceChildren(...items);
}

function addCategory(event) {
  event.preventDefault();
  const type = $("category-type").value;
  const name = cleanName($("category-name").value);
  const status = $("category-status");
  if (!name) {
    status.textContent = "Enter a category name.";
    return;
  }
  const existing = findCategory(categoryNames(type), name);
  if (existing) {
    status.textContent = `"${existing}" is already in your ${type} categories.`;
    return;
  }
  if (!saveCustomCategories({ ...customCategories, [type]: [...customCategories[type], name] })) return;
  $("category-name").value = "";
  render();
  // Select the new category, unless an entry is being edited.
  if (!editingId) {
    $("type").value = type;
    fillCategories(name);
  }
  status.textContent = `Added "${name}" to your ${type} categories.`;
}

function removeCategory(type, name) {
  const next = { ...customCategories, [type]: customCategories[type].filter((n) => n !== name) };
  if (!saveCustomCategories(next)) return;
  render();
  $("category-status").textContent = `Removed "${name}".`;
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
  fillCategories(entry.category);
  $("amount").value = entry.amount;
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
  showPeriodOf(entry.date);
  render();
}

function csvText(rows) {
  const cell = (value) => {
    let text = String(value);
    // Stop spreadsheets from running a note such as "=1+1" as a formula.
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}

// Undoes the apostrophe that csvText adds before formula characters.
function plainText(text) {
  return text.replace(/^'(?=[=+\-@])/, "");
}

function toCsv(list) {
  const rows = list.map((e) => [e.date, TYPE_NAMES[e.type], e.category, e.note, e.amount.toFixed(2)]);
  return csvText([["Date", "Type", "Category", "Note", "Amount"], ...rows]);
}

function downloadCsv(text, filename) {
  // The leading BOM lets Excel read non-English notes correctly.
  const blob = new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" });
  const link = element("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function exportCsv() {
  const year = $("filter-year").value;
  const period = $("filter-month").value || (year ? `FY${yearLabel(Number(year))}` : "all");
  downloadCsv(toCsv(visibleEntries()), `cashflow-${period}.csv`);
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
  // Grows as new categories are found, so "Pets" and "pets" in one file become one category.
  const knownNames = { income: categoryNames("income"), expense: categoryNames("expense") };
  const newCategories = [];
  rows.forEach((row, index) => {
    if (row.every((value) => !value.trim())) return;
    const get = (column) => (row[column] ?? "").trim();
    // Files from the earlier expense tracker have no Type column.
    const kind = type === -1 ? "expense" : get(type).toLowerCase();
    const known = Object.hasOwn(knownNames, kind) ? knownNames[kind] : null;
    const plain = (column) => plainText(get(column));
    const name = cleanName(plain(category));
    const existing = known && findCategory(known, name);
    const entry = {
      date: get(date),
      type: kind,
      category: existing ?? name,
      note: plain(note).slice(0, 100),
      amount: Math.round(Number(get(amount)) * 100) / 100,
    };
    let problem = "";
    if (!isRealDate(entry.date)) problem = "date must look like 2026-12-31";
    else if (!known) problem = "type must be Income or Expense";
    else if (!name) problem = "category is missing";
    else if (name.length > MAX_CATEGORY_LENGTH) problem = `category is longer than ${MAX_CATEGORY_LENGTH} characters`;
    else if (!(entry.amount > 0 && Number.isFinite(entry.amount))) problem = "amount must be a number above 0";
    if (problem) {
      problems.push(`Row ${index + 2}: ${problem}`);
      return;
    }
    if (!existing) {
      known.push(name);
      newCategories.push(name);
    }
    valid.push(entry);
  });
  return { valid, problems, newCategories };
}

const entryKey = (e) => JSON.stringify([e.date, e.type, e.category, e.note, e.amount]);

// Skips items already saved. Counting matches keeps genuine repeats,
// such as two identical bus fares on one day.
function withoutDuplicates(list, savedItems, key) {
  const saved = new Map();
  for (const item of savedItems) saved.set(key(item), (saved.get(key(item)) ?? 0) + 1);
  return list.filter((item) => {
    const left = saved.get(key(item)) ?? 0;
    if (left > 0) saved.set(key(item), left - 1);
    return left === 0;
  });
}

function importSummary(added, valid, problems, newNames, newLabel) {
  const lines = [`Added ${added}. Already saved: ${valid - added}. Rows with problems: ${problems.length}.`];
  if (newNames.length > 0) lines.push(`${newLabel}: ${newNames.join(", ")}.`);
  lines.push(...problems.slice(0, 5));
  if (problems.length > 5) lines.push(`…and ${problems.length - 5} more.`);
  return lines.join("\n");
}

async function importCsv(file) {
  const status = $("import-status");
  status.textContent = "";
  try {
    const { valid, problems, newCategories } = readEntries(await file.text());
    const added = withoutDuplicates(valid, entries, entryKey);
    if (added.length > 0) {
      if (!save([...entries, ...added.map((e) => ({ id: newId(), ...e }))])) {
        throw new Error("The browser could not save the entries.");
      }
      showAll();
    }
    status.textContent = importSummary(added.length, valid.length, problems, newCategories, "New categories");
  } catch (error) {
    status.textContent = `Nothing was imported. ${error.message}`;
  }
}

function connectImport(buttonId, inputId, importFile) {
  $(buttonId).addEventListener("click", () => $(inputId).click());
  $(inputId).addEventListener("change", async (event) => {
    const [file] = event.target.files;
    if (file) await importFile(file);
    event.target.value = ""; // lets the same file be chosen again
  });
}

// ---------- Start ----------

fillPeriodFilters();
$("filter-year").value = financialYear(today()); // start on the current financial year

$("entry-form").addEventListener("submit", submitEntry);
$("type").addEventListener("change", () => fillCategories());
$("category-form").addEventListener("submit", addCategory);
$("cancel").addEventListener("click", resetForm);
$("filter-year").addEventListener("input", render);
$("filter-month").addEventListener("input", render);
$("filter-kind").addEventListener("input", render);
$("clear-filters").addEventListener("click", showAll);
$("export").addEventListener("click", exportCsv);
connectImport("import", "import-file", importCsv);

resetForm();
render();
