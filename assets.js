// The Assets page. Uses the shared helpers in app.js, which must load first.

const ASSET_KEY = "expense-tracker-assets";
const ASSET_TYPE_KEY = "expense-tracker-asset-types";

// Details that can be recorded. "money" fields are numbers shown as an amount.
const ASSET_FIELDS = {
  weight: { label: "Weight (grams)", kind: "number", step: "0.001" },
  purity: { label: "Purity", kind: "text", hint: "For example 22K or 999" },
  location: { label: "Location", kind: "text" },
  area: { label: "Area (sq ft)", kind: "number", step: "0.01" },
  model: { label: "Model and year", kind: "text" },
  registration: { label: "Registration number", kind: "text" },
  bank: { label: "Bank", kind: "text" },
  rate: { label: "Interest rate (% a year)", kind: "number", step: "0.01" },
  maturity: { label: "Maturity date", kind: "date" },
  insurer: { label: "Insurance company", kind: "text" },
  plan: { label: "Plan type", kind: "text", hint: "For example term, health or car" },
  policy: { label: "Policy number (last 4 digits)", kind: "text", max: 4 },
  cover: { label: "Cover amount (₹)", kind: "money", step: "0.01" },
  premium: { label: "Yearly premium (₹)", kind: "money", step: "0.01" },
  renewal: { label: "Renewal date", kind: "date" },
  details: { label: "Details", kind: "text" },
};

// Built-in types. People can add their own in the app, with details recorded as text.
const ASSET_TYPES = {
  Gold: ["weight", "purity"],
  Silver: ["weight", "purity"],
  Home: ["location", "area"],
  Car: ["model", "registration"],
  Plot: ["location", "area"],
  FD: ["bank", "rate", "maturity"],
  Insurance: ["insurer", "plan", "policy", "cover", "premium", "renewal"],
  Other: ["details"],
};

const MAX_DETAIL_LENGTH = 60;
const MAX_TYPE_LENGTH = 30;
const MAX_LABEL_LENGTH = 40;
const MAX_TYPE_DETAILS = 8;
const ASSET_COLUMNS = ["Type", "Name", "Current value", "Amount invested", "Purchase or start date", "Note"];

let assets = loadAssets();
let customTypes = loadCustomTypes(); // each has a name and a list of detail labels
let editingAssetId = null;

// ---------- Storage ----------

function loadAssets() {
  try {
    const saved = JSON.parse(localStorage.getItem(ASSET_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function loadCustomTypes() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(ASSET_TYPE_KEY));
  } catch {
    // Unreadable data is treated as no custom types.
  }
  const types = (Array.isArray(saved) ? saved : []).filter((t) => t?.name && Array.isArray(t.labels));
  // Keep every saved asset usable, even if its type was lost.
  for (const asset of assets) {
    if (!Object.hasOwn(ASSET_TYPES, asset.type) && !types.some((t) => t.name === asset.type)) {
      types.push({ name: asset.type, labels: Object.keys(asset.details) });
    }
  }
  return types;
}

function saveCustomTypes(next) {
  try {
    localStorage.setItem(ASSET_TYPE_KEY, JSON.stringify(next));
  } catch {
    $("type-status").textContent = "Could not save. Your browser's storage is full or blocked.";
    return false;
  }
  customTypes = next;
  return true;
}

// Built-in and added types, with "Other" last.
function assetTypeNames() {
  const builtIn = Object.keys(ASSET_TYPES).filter((name) => name !== "Other");
  return [...builtIn, ...customTypes.map((t) => t.name), "Other"];
}

// The details a type records. An added type uses the label itself as the key.
function fieldsOf(type) {
  if (Object.hasOwn(ASSET_TYPES, type)) return ASSET_TYPES[type].map((key) => ({ key, ...ASSET_FIELDS[key] }));
  const labels = customTypes.find((t) => t.name === type)?.labels ?? [];
  return labels.map((label) => ({ key: label, label, kind: "text" }));
}

function saveAssets(next) {
  try {
    localStorage.setItem(ASSET_KEY, JSON.stringify(next));
  } catch {
    $("asset-error").textContent = "Could not save. Your browser's storage is full or blocked.";
    return false;
  }
  assets = next;
  $("asset-error").textContent = "";
  return true;
}

// ---------- Rendering ----------

const sumOf = (list, read) => sum(list.map((item) => ({ amount: read(item) ?? 0 })));

// The amount invested is optional, so only assets that have one count towards gain or loss.
function assetGain(asset) {
  return asset.cost === null ? null : Math.round((asset.value - asset.cost) * 100) / 100;
}

function gainText(gain, cost) {
  const percent = cost > 0 ? ` (${((Math.abs(gain) / cost) * 100).toFixed(1)}%)` : "";
  if (gain === 0) return "No gain or loss";
  return `${gain > 0 ? "Gain" : "Loss"} ${money.format(Math.abs(gain))}${percent}`;
}

function renderAssets() {
  const invested = assets.filter((a) => a.cost !== null);
  $("asset-value").textContent = money.format(sumOf(assets, (a) => a.value));
  $("asset-cost").textContent = money.format(sumOf(invested, (a) => a.cost));
  $("asset-gain").textContent = money.format(sumOf(invested, assetGain));
  $("asset-cover").textContent = money.format(sumOf(assets, (a) => a.details.cover));

  const totals = assetTypeNames().map((type) => ({
    name: type,
    total: sumOf(assets.filter((a) => a.type === type), (a) => a.value),
  }));
  drawBars($("asset-chart"), totals, "asset-bar", "Add an asset to see its value here.");

  const list = [...assets].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  $("asset-list").replaceChildren(...list.map(renderAsset));
  $("asset-empty").hidden = assets.length > 0;
  $("asset-export").disabled = assets.length === 0;
  renderCustomTypes();
}

function renderAsset(asset) {
  const item = element("li");
  const top = element("div", "asset-row");
  top.append(element("strong", "", asset.name), element("strong", "num", money.format(asset.value)));

  const gain = assetGain(asset);
  const second = element("div", "asset-row muted");
  second.append(element("span", "", asset.type), element("span", "num", gain === null ? "" : gainText(gain, asset.cost)));

  const facts = element("dl");
  const addFact = (label, value) => {
    const pair = element("div");
    pair.append(element("dt", "", label), element("dd", "", value));
    facts.append(pair);
  };
  if (asset.cost !== null) addFact("Amount invested", money.format(asset.cost));
  if (asset.date) addFact("Purchase or start date", asset.date);
  for (const { key, label, kind } of fieldsOf(asset.type)) {
    const value = asset.details[key];
    if (value === undefined) continue;
    addFact(label.replace(" (₹)", ""), kind === "money" ? money.format(value) : String(value));
  }
  if (asset.note) addFact("Note", asset.note);

  const actions = element("div", "asset-actions");
  const edit = element("button", "link", "Edit");
  const remove = element("button", "link danger", "Delete");
  edit.type = remove.type = "button";
  edit.setAttribute("aria-label", `Edit ${asset.name}`);
  remove.setAttribute("aria-label", `Delete ${asset.name}`);
  edit.addEventListener("click", () => startAssetEdit(asset));
  remove.addEventListener("click", () => deleteAsset(asset));
  actions.append(edit, remove);

  item.append(top, second, facts, actions);
  return item;
}

// ---------- Form ----------

const fieldInput = (key) => [...$("asset-fields").querySelectorAll("input")].find((input) => input.dataset.key === key);

// Shows the detail fields for the chosen type, filled with the given values.
function showAssetFields(values = {}) {
  const type = $("asset-type").value;
  $("asset-fields").replaceChildren(...fieldsOf(type).map(({ key, label, kind, step, hint, max }) => {
    const input = element("input");
    input.dataset.key = key;
    input.type = kind === "money" ? "number" : kind;
    if (step) {
      input.min = "0";
      input.step = step;
      input.inputMode = "decimal";
    }
    if (kind === "text") input.maxLength = max ?? MAX_DETAIL_LENGTH;
    if (hint) input.placeholder = hint;
    input.value = values[key] ?? "";
    const wrapper = element("label", "", label);
    wrapper.append(input);
    return wrapper;
  }));

  // Premiums are not an investment, so insurance has no amount invested.
  const insurance = type === "Insurance";
  $("asset-cost-label").hidden = insurance;
  $("asset-hint").hidden = !insurance;
}

function resetAssetForm() {
  const type = $("asset-type").value;
  editingAssetId = null;
  $("asset-form").reset();
  $("asset-type").value = type;
  showAssetFields();
  $("asset-form-title").textContent = "Add asset";
  $("asset-submit").textContent = "Add asset";
  $("asset-cancel").hidden = true;
}

function startAssetEdit(asset) {
  editingAssetId = asset.id;
  $("asset-type").value = asset.type;
  $("asset-name").value = asset.name;
  $("asset-current").value = asset.value;
  $("asset-invested").value = asset.cost ?? "";
  $("asset-date").value = asset.date;
  $("asset-note").value = asset.note;
  showAssetFields(asset.details);
  $("asset-form-title").textContent = "Edit asset";
  $("asset-submit").textContent = "Save changes";
  $("asset-cancel").hidden = false;
  $("asset-name").focus();
}

function submitAsset(event) {
  event.preventDefault();
  const type = $("asset-type").value;
  const name = cleanName($("asset-name").value);
  if (!name) {
    $("asset-error").textContent = "Enter a name for the asset.";
    return;
  }
  const details = {};
  for (const { key, kind } of fieldsOf(type)) {
    const text = fieldInput(key).value.trim();
    if (text) details[key] = ["number", "money"].includes(kind) ? Number(text) : text;
  }
  const cost = $("asset-invested").value;
  const asset = {
    id: editingAssetId ?? newId(),
    type,
    name,
    value: Number($("asset-current").value),
    cost: type === "Insurance" || cost === "" ? null : Number(cost),
    date: $("asset-date").value,
    note: $("asset-note").value.trim(),
    details,
  };
  const next = editingAssetId
    ? assets.map((a) => (a.id === editingAssetId ? asset : a))
    : [...assets, asset];
  if (!saveAssets(next)) return;
  resetAssetForm();
  renderAssets();
}

function deleteAsset(asset) {
  if (!confirm(`Delete ${asset.name} (${asset.type})?`)) return;
  if (!saveAssets(assets.filter((a) => a.id !== asset.id))) return;
  if (editingAssetId === asset.id) resetAssetForm();
  renderAssets();
}

// ---------- Asset types ----------

// Rebuilds the type list, keeping the given type selected if it still exists.
function fillAssetTypes(selected) {
  const names = assetTypeNames();
  $("asset-type").replaceChildren(...names.map((name) => new Option(name, name)));
  $("asset-type").value = names.includes(selected) ? selected : names[0];
}

function renderCustomTypes() {
  $("custom-types").replaceChildren(...customTypes.map(({ name, labels }) => {
    const item = element("li");
    item.append(element("span", "", labels.length > 0 ? `${name}: ${labels.join(", ")}` : name));
    if (assets.some((a) => a.type === name)) {
      item.append(element("span", "muted", "In use"));
    } else {
      const remove = element("button", "link danger", "Remove");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${name}`);
      remove.addEventListener("click", () => removeAssetType(name));
      item.append(remove);
    }
    return item;
  }));
}

// Splits "Units, Folio number" into labels, dropping blanks and repeats.
function readLabels(text) {
  const labels = [];
  for (const label of text.split(",").map(cleanName)) {
    if (label && !findCategory(labels, label)) labels.push(label);
  }
  return labels;
}

function addAssetType(event) {
  event.preventDefault();
  const status = $("type-status");
  const name = cleanName($("type-name").value);
  const labels = readLabels($("type-details").value);
  const existing = findCategory(assetTypeNames(), name);
  const custom = customTypes.find((t) => t.name === existing);
  const newLabels = custom ? labels.filter((label) => !findCategory(custom.labels, label)) : labels;
  const reserved = labels.find((label) => findCategory(ASSET_COLUMNS, label));
  const long = labels.find((label) => label.length > MAX_LABEL_LENGTH);

  let problem = "";
  if (!name) problem = "Enter a type name.";
  else if (existing && newLabels.length === 0) problem = `"${existing}" is already in your asset types.`;
  else if (existing && !custom) problem = `"${existing}" is a built-in type, so its details cannot be changed.`;
  else if (reserved) problem = `Every asset already has "${findCategory(ASSET_COLUMNS, reserved)}", so leave it out.`;
  else if (long) problem = `Keep each detail to ${MAX_LABEL_LENGTH} characters or fewer.`;
  else if ((custom?.labels.length ?? 0) + newLabels.length > MAX_TYPE_DETAILS) problem = `A type can have up to ${MAX_TYPE_DETAILS} details.`;
  if (problem) {
    status.textContent = problem;
    return;
  }

  const next = custom
    ? customTypes.map((t) => (t === custom ? { name: t.name, labels: [...t.labels, ...newLabels] } : t))
    : [...customTypes, { name, labels }];
  if (!saveCustomTypes(next)) return;
  $("type-form").reset();
  refreshAssetTypes(editingAssetId ? $("asset-type").value : existing ?? name);
  status.textContent = custom
    ? `Added ${newLabels.join(", ")} to "${existing}".`
    : `Added "${name}" to your asset types.`;
}

function removeAssetType(name) {
  if (!saveCustomTypes(customTypes.filter((t) => t.name !== name))) return;
  refreshAssetTypes($("asset-type").value);
  $("type-status").textContent = `Removed "${name}".`;
}

// Updates the form and lists after the types change, keeping details already typed in.
function refreshAssetTypes(selected) {
  const typed = {};
  for (const input of $("asset-fields").querySelectorAll("input")) typed[input.dataset.key] = input.value;
  const sameType = $("asset-type").value === selected;
  fillAssetTypes(selected);
  showAssetFields(sameType ? typed : {});
  renderAssets();
}

// ---------- CSV ----------

function assetsCsv() {
  const labels = Object.values(ASSET_FIELDS).map((field) => field.label);
  for (const label of customTypes.flatMap((t) => t.labels)) {
    if (!findCategory(labels, label)) labels.push(label);
  }
  return csvText([
    [...ASSET_COLUMNS, ...labels],
    ...assets.map((a) => {
      const fields = fieldsOf(a.type);
      const detail = (label) => {
        const field = fields.find((f) => f.label.toLowerCase() === label.toLowerCase());
        return field ? a.details[field.key] ?? "" : "";
      };
      return [a.type, a.name, a.value, a.cost ?? "", a.date, a.note, ...labels.map(detail)];
    }),
  ]);
}

// Lists the types in a file that are new, and added types that gain details from it.
// A type's details are the extra columns that its rows fill in.
function readFileTypes(header, rows, column) {
  const types = customTypes.map((t) => ({ name: t.name, labels: [...t.labels] }));
  const labels = header.map((label) => cleanName(plainText(label.trim())));
  for (const row of rows) {
    const name = cleanName(plainText((row[column("Type")] ?? "").trim()));
    if (!name || name.length > MAX_TYPE_LENGTH || findCategory(Object.keys(ASSET_TYPES), name)) continue;
    let type = types.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (!type) types.push(type = { name, labels: [] });
    labels.forEach((label, index) => {
      const usable = label && label.length <= MAX_LABEL_LENGTH && !findCategory(ASSET_COLUMNS, label);
      if (usable && (row[index] ?? "").trim() && !findCategory(type.labels, label)) type.labels.push(label);
    });
  }
  return types;
}

function readAssets(text) {
  const [header = [], ...rows] = parseCsv(text);
  const names = header.map((name) => cleanName(plainText(name.trim())).toLowerCase());
  const column = (name) => names.indexOf(name.toLowerCase());
  if (["Type", "Name", "Current value"].some((name) => column(name) === -1)) {
    throw new Error("This is not an assets file. The first row must have the columns Type, Name and Current value.");
  }

  const fileTypes = readFileTypes(header, rows, column);
  const typeNames = [...Object.keys(ASSET_TYPES), ...fileTypes.map((t) => t.name)];
  const valid = [];
  const problems = [];
  rows.forEach((row, index) => {
    if (row.every((value) => !value.trim())) return;
    const get = (name) => plainText((row[column(name)] ?? "").trim());
    let problem = "";
    const readNumber = (name, places = 2) => {
      const value = Number(get(name));
      if (!(value >= 0 && Number.isFinite(value))) problem ||= `${name} must be a number, 0 or more`;
      return Math.round(value * 10 ** places) / 10 ** places;
    };
    const readDate = (name) => {
      const value = get(name);
      if (value && !isRealDate(value)) problem ||= `${name} must look like 2026-12-31`;
      return value;
    };

    const type = findCategory(typeNames, cleanName(get("Type")));
    const name = cleanName(get("Name"));
    if (!get("Type")) problem = "type is missing";
    else if (!type) problem = `type is longer than ${MAX_TYPE_LENGTH} characters`;
    else if (!name) problem = "name is missing";
    else if (!get("Current value")) problem = "Current value is missing";

    const asset = {
      type,
      name: name.slice(0, MAX_DETAIL_LENGTH),
      value: readNumber("Current value"),
      cost: type === "Insurance" || !get("Amount invested") ? null : readNumber("Amount invested"),
      date: readDate("Purchase or start date"),
      note: get("Note").slice(0, 100),
      details: {},
    };
    const fileType = fileTypes.find((t) => t.name === type);
    const fields = fileType
      ? fileType.labels.map((label) => ({ key: label, label, kind: "text" }))
      : fieldsOf(type);
    for (const { key, label, kind, max } of fields) {
      const value = get(label);
      if (!value) continue;
      if (kind === "date") asset.details[key] = readDate(label);
      else if (kind === "text") asset.details[key] = value.slice(0, max ?? MAX_DETAIL_LENGTH);
      else asset.details[key] = readNumber(label, key === "weight" ? 3 : 2);
    }

    if (problem) problems.push(`Row ${index + 2}: ${problem}`);
    else valid.push(asset);
  });
  return { valid, problems, fileTypes };
}

const assetKey = (a) => JSON.stringify([
  a.type, a.name, a.value, a.cost, a.date, a.note, Object.entries(a.details).sort(([x], [y]) => (x < y ? -1 : 1)),
]);

async function importAssets(file) {
  const status = $("asset-import-status");
  status.textContent = "";
  try {
    const { valid, problems, fileTypes } = readAssets(await file.text());
    const added = withoutDuplicates(valid, assets, assetKey);
    const before = customTypes;
    const newTypes = fileTypes.filter((t) => !before.some((b) => b.name === t.name) && added.some((a) => a.type === t.name));
    if (added.length > 0) {
      // Take new types and details only from rows that are being added.
      const kept = fileTypes
        .map((t) => (added.some((a) => a.type === t.name) ? t : before.find((b) => b.name === t.name)))
        .filter(Boolean);
      if (!saveCustomTypes(kept)) throw new Error("The browser could not save the asset types.");
      if (!saveAssets([...assets, ...added.map((a) => ({ id: newId(), ...a }))])) {
        saveCustomTypes(before);
        throw new Error("The browser could not save the assets.");
      }
      refreshAssetTypes($("asset-type").value);
    }
    status.textContent = importSummary(added.length, valid.length, problems, newTypes.map((t) => t.name), "New asset types");
  } catch (error) {
    status.textContent = `Nothing was imported. ${error.message}`;
  }
}

// ---------- Switching pages ----------

function showView() {
  const onAssets = location.hash === "#assets";
  $("cash-view").hidden = onAssets;
  $("assets-view").hidden = !onAssets;
  for (const [id, current] of [["tab-cash", !onAssets], ["tab-assets", onAssets]]) {
    if (current) $(id).setAttribute("aria-current", "page");
    else $(id).removeAttribute("aria-current");
  }
}

// ---------- Start ----------

fillAssetTypes();
$("asset-type").addEventListener("change", () => showAssetFields());
$("asset-form").addEventListener("submit", submitAsset);
$("asset-cancel").addEventListener("click", resetAssetForm);
$("type-form").addEventListener("submit", addAssetType);
$("asset-export").addEventListener("click", () => downloadCsv(assetsCsv(), "assets.csv"));
connectImport("asset-import", "asset-import-file", importAssets);
window.addEventListener("hashchange", showView);

resetAssetForm();
renderAssets();
showView();
