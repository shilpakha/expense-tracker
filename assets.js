// The Assets page. Uses the shared helpers in app.js, which must load first.

const ASSET_KEY = "expense-tracker-assets";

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

let assets = loadAssets();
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

  const totals = Object.keys(ASSET_TYPES).map((type) => ({
    name: type,
    total: sumOf(assets.filter((a) => a.type === type), (a) => a.value),
  }));
  drawBars($("asset-chart"), totals, "asset-bar", "Add an asset to see its value here.");

  const list = [...assets].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  $("asset-list").replaceChildren(...list.map(renderAsset));
  $("asset-empty").hidden = assets.length > 0;
  $("asset-export").disabled = assets.length === 0;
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
  for (const key of ASSET_TYPES[asset.type]) {
    const value = asset.details[key];
    if (value === undefined) continue;
    const { label, kind } = ASSET_FIELDS[key];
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

const fieldInput = (key) => $(`asset-field-${key}`);

// Shows the detail fields for the chosen type, filled with the given values.
function showAssetFields(values = {}) {
  const type = $("asset-type").value;
  $("asset-fields").replaceChildren(...ASSET_TYPES[type].map((key) => {
    const { label, kind, step, hint, max } = ASSET_FIELDS[key];
    const input = element("input");
    input.id = `asset-field-${key}`;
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
  for (const key of ASSET_TYPES[type]) {
    const text = fieldInput(key).value.trim();
    if (text) details[key] = ["number", "money"].includes(ASSET_FIELDS[key].kind) ? Number(text) : text;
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

// ---------- CSV ----------

const ASSET_COLUMNS = ["Type", "Name", "Current value", "Amount invested", "Purchase or start date", "Note"];

function assetsCsv() {
  const keys = Object.keys(ASSET_FIELDS);
  return csvText([
    [...ASSET_COLUMNS, ...keys.map((key) => ASSET_FIELDS[key].label)],
    ...assets.map((a) => [a.type, a.name, a.value, a.cost ?? "", a.date, a.note, ...keys.map((key) => a.details[key] ?? "")]),
  ]);
}

function readAssets(text) {
  const [header = [], ...rows] = parseCsv(text);
  const names = header.map((name) => name.trim().toLowerCase());
  const column = (name) => names.indexOf(name.toLowerCase());
  if (["Type", "Name", "Current value"].some((name) => column(name) === -1)) {
    throw new Error("This is not an assets file. The first row must have the columns Type, Name and Current value.");
  }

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

    const type = findCategory(Object.keys(ASSET_TYPES), get("Type"));
    const name = cleanName(get("Name"));
    if (!type) problem = `unknown asset type "${get("Type")}"`;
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
    for (const key of ASSET_TYPES[type] ?? []) {
      const { label, kind, max } = ASSET_FIELDS[key];
      const value = get(label);
      if (!value) continue;
      if (kind === "date") asset.details[key] = readDate(label);
      else if (kind === "text") asset.details[key] = value.slice(0, max ?? MAX_DETAIL_LENGTH);
      else asset.details[key] = readNumber(label, key === "weight" ? 3 : 2);
    }

    if (problem) problems.push(`Row ${index + 2}: ${problem}`);
    else valid.push(asset);
  });
  return { valid, problems };
}

const assetKey = (a) => JSON.stringify([
  a.type, a.name, a.value, a.cost, a.date, a.note, ASSET_TYPES[a.type].map((key) => a.details[key] ?? null),
]);

async function importAssets(file) {
  const status = $("asset-import-status");
  status.textContent = "";
  try {
    const { valid, problems } = readAssets(await file.text());
    const added = withoutDuplicates(valid, assets, assetKey);
    if (added.length > 0) {
      if (!saveAssets([...assets, ...added.map((a) => ({ id: newId(), ...a }))])) {
        throw new Error("The browser could not save the assets.");
      }
      renderAssets();
    }
    status.textContent = importSummary(added.length, valid.length, problems);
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

$("asset-type").append(...Object.keys(ASSET_TYPES).map((type) => new Option(type, type)));
$("asset-type").addEventListener("change", () => showAssetFields());
$("asset-form").addEventListener("submit", submitAsset);
$("asset-cancel").addEventListener("click", resetAssetForm);
$("asset-export").addEventListener("click", () => downloadCsv(assetsCsv(), "assets.csv"));
connectImport("asset-import", "asset-import-file", importAssets);
window.addEventListener("hashchange", showView);

resetAssetForm();
renderAssets();
showView();
