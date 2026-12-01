const LOCAL_HEADER = { "X-Local-Yandex-Disk": "1" };

const el = {
  health: document.querySelector("#health"),
  accountLabel: document.querySelector("#accountLabel"),
  token: document.querySelector("#token"),
  addAccount: document.querySelector("#addAccount"),
  accountSetup: document.querySelector("#accountSetup"),
  accounts: document.querySelector("#accounts"),
  checkToken: document.querySelector("#checkToken"),
  loadDiskInfo: document.querySelector("#loadDiskInfo"),
  file: document.querySelector("#file"),
  diskDestination: document.querySelector("#diskDestination"),
  browseDisk: document.querySelector("#browseDisk"),
  diskPicker: document.querySelector("#diskPicker"),
  diskPickerUp: document.querySelector("#diskPickerUp"),
  diskPickerLocation: document.querySelector("#diskPickerLocation"),
  diskPickerStatus: document.querySelector("#diskPickerStatus"),
  diskPickerFolders: document.querySelector("#diskPickerFolders"),
  diskPickerMore: document.querySelector("#diskPickerMore"),
  diskPickerSelect: document.querySelector("#diskPickerSelect"),
  diskPickerNew: document.querySelector("#diskPickerNew"),
  diskPickerCreate: document.querySelector("#diskPickerCreate"),
  diskPickerName: document.querySelector("#diskPickerName"),
  diskPickerCreateSubmit: document.querySelector("#diskPickerCreateSubmit"),
  diskPickerCreateError: document.querySelector("#diskPickerCreateError"),
  overwrite: document.querySelector("#overwrite"),
  overwriteOption: document.querySelector("#overwriteOption"),
  folderConflict: document.querySelector("#folderConflict"),
  conflictPath: document.querySelector("#conflictPath"),
  applyToRemaining: document.querySelector("#applyToRemaining"),
  publishAfter: document.querySelector("#publishAfter"),
  upload: document.querySelector("#upload"),
  output: document.querySelector("#output"),
};

const diskRoot = "disk:/";
let destination;
let pickerAccount;
let pickerPath = diskRoot;
let pickerOffset = 0;
let pickerRequest = 0;

function selectedAccountId() {
  return el.accounts.value;
}

function showDestination() {
  el.diskDestination.textContent = destination?.accountId === selectedAccountId()
    ? displayDiskPath(destination.path)
    : "Папка не выбрана";
}

function displayDiskPath(path) {
  return path === diskRoot ? "Мой Диск" : `Мой Диск / ${path.slice(diskRoot.length).split("/").join(" / ")}`;
}

async function openDiskFolder(path, offset = 0) {
  const request = ++pickerRequest;
  pickerPath = path;
  el.diskPickerLocation.textContent = displayDiskPath(path);
  el.diskPickerUp.disabled = path === diskRoot;
  el.diskPickerSelect.disabled = true;
  el.diskPickerNew.disabled = true;
  el.diskPickerMore.hidden = true;
  el.diskPickerStatus.textContent = "Загружаем папки…";
  if (!offset) {
    closeCreateFolder();
    el.diskPickerFolders.replaceChildren();
  }
  try {
    const query = new URLSearchParams({ path, offset });
    const result = await api(`/api/accounts/${pickerAccount}/list?${query}`);
    if (request !== pickerRequest || !el.diskPicker.open) return;
    if (result.type !== "dir") throw new Error("Этот путь не является папкой.");
    const listing = result._embedded ?? {};
    const items = listing.items ?? [];
    for (const item of items) {
      if (item.type !== "dir" || !item.path?.startsWith(diskRoot)) continue;
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary";
      button.textContent = `${item.name} ›`;
      button.addEventListener("click", () => openDiskFolder(item.path));
      row.append(button);
      el.diskPickerFolders.append(row);
    }
    pickerOffset = offset + items.length;
    el.diskPickerMore.hidden = !items.length || pickerOffset >= (listing.total ?? pickerOffset);
    el.diskPickerStatus.textContent = el.diskPickerFolders.childElementCount || !el.diskPickerMore.hidden ? "" : "Вложенных папок нет.";
    el.diskPickerSelect.disabled = false;
    el.diskPickerNew.disabled = false;
  } catch (error) {
    if (request !== pickerRequest || !el.diskPicker.open) return;
    el.diskPickerStatus.textContent = error.message || "Не удалось открыть папку.";
    if (offset) {
      el.diskPickerMore.hidden = false;
      el.diskPickerSelect.disabled = false;
      el.diskPickerNew.disabled = false;
    }
  }
}

el.accounts.addEventListener("change", showDestination);
el.browseDisk.addEventListener("click", () => {
  pickerAccount = selectedAccountId();
  if (!pickerAccount) return showError(new Error("Выберите аккаунт."));
  el.diskPicker.showModal();
  openDiskFolder(destination?.accountId === pickerAccount ? destination.path : diskRoot);
});
el.diskPickerUp.addEventListener("click", () => {
  const parent = pickerPath.slice(0, pickerPath.lastIndexOf("/"));
  openDiskFolder(parent === "disk:" ? diskRoot : parent);
});
el.diskPickerMore.addEventListener("click", () => openDiskFolder(pickerPath, pickerOffset));
el.diskPickerSelect.addEventListener("click", () => {
  destination = { accountId: pickerAccount, path: pickerPath };
  showDestination();
  el.diskPicker.close();
  el.browseDisk.focus();
});

function closeCreateFolder() {
  el.diskPickerCreate.hidden = true;
  el.diskPickerNew.setAttribute("aria-expanded", "false");
  el.diskPickerCreate.reset();
  el.diskPickerCreateError.textContent = "";
}

el.diskPicker.addEventListener("close", closeCreateFolder);
el.diskPickerNew.addEventListener("click", () => {
  if (!el.diskPickerCreate.hidden) return closeCreateFolder();
  el.diskPickerCreate.hidden = false;
  el.diskPickerNew.setAttribute("aria-expanded", "true");
  el.diskPickerName.focus();
});

el.diskPickerCreate.addEventListener("submit", event => {
  event.preventDefault();
  if (el.diskPickerNew.disabled || el.diskPickerCreateSubmit.disabled) return;
  const name = el.diskPickerName.value.trim();
  if (!name || name === "." || name === ".." || /[/\\]/.test(name)) {
    el.diskPickerCreateError.textContent = "Введите название одной папки без косых черт.";
    return;
  }
  const request = pickerRequest;
  const path = `${pickerPath.replace(/\/$/, "")}/${name}`;
  el.diskPickerCreateError.textContent = "";
  withBusy(el.diskPickerCreateSubmit, async () => {
    await api(`/api/accounts/${pickerAccount}/folders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    });
    if (request !== pickerRequest || !el.diskPicker.open) return;
    closeCreateFolder();
    await openDiskFolder(path);
    if (el.diskPicker.open && pickerPath === path && !el.diskPickerSelect.disabled) el.diskPickerSelect.focus();
  }).catch(error => {
    if (request === pickerRequest && el.diskPicker.open) el.diskPickerCreateError.textContent = error.message;
  });
});

function storageMode() {
  return document.querySelector("input[name='storage']:checked").value;
}

function uploadMode() {
  return document.querySelector("input[name='uploadMode']:checked").value;
}

function configureUploadPicker() {
  const folderMode = uploadMode() === "folder";
  el.file.value = "";
  el.file.multiple = folderMode;
  el.overwriteOption.hidden = folderMode;
  if (folderMode) {
    el.file.setAttribute("webkitdirectory", "");
    el.file.setAttribute("directory", "");
  } else {
    el.file.removeAttribute("webkitdirectory");
    el.file.removeAttribute("directory");
    el.file.multiple = false;
  }
}

function show(value) {
  el.output.textContent = JSON.stringify(value, null, 2);
}

function showError(error) {
  show({ error: error.message || String(error) });
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.method && options.method !== "GET" ? LOCAL_HEADER : {}),
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(payload?.detail || `HTTP ${response.status}`);
  }
  return payload;
}

async function withBusy(button, action) {
  button.disabled = true;
  try {
    return await action();
  } finally {
    button.disabled = false;
  }
}

async function refreshAccounts() {
  const previous = selectedAccountId();
  const accounts = await api("/api/accounts");
  el.accounts.innerHTML = "";
  for (const account of accounts) {
    const option = document.createElement("option");
    option.value = account.id;
    option.textContent = `${account.label} (${account.token_source ?? account.token_storage})`;
    el.accounts.append(option);
  }
  if (!accounts.length) {
    el.accountSetup.open = true;
    const option = document.createElement("option");
    option.textContent = "Добавьте аккаунт";
    option.value = "";
    el.accounts.append(option);
  }
  if (accounts.some(account => account.id === previous)) el.accounts.value = previous;
  showDestination();
}

el.addAccount.addEventListener("click", () =>
  withBusy(el.addAccount, async () => {
    const payload = await api("/api/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: el.accountLabel.value,
        token: el.token.value,
        storage: storageMode(),
      }),
    });
    el.token.value = "";
    show(payload);
    await refreshAccounts();
  }).catch(showError),
);

el.checkToken.addEventListener("click", () =>
  withBusy(el.checkToken, async () => {
    const id = selectedAccountId();
    if (!id) throw new Error("Выберите аккаунт.");
    show(await api(`/api/accounts/${id}/check`, { method: "POST" }));
  }).catch(showError),
);

el.loadDiskInfo.addEventListener("click", () =>
  withBusy(el.loadDiskInfo, async () => {
    const id = selectedAccountId();
    if (!id) throw new Error("Выберите аккаунт.");
    show(await api(`/api/accounts/${id}/disk-info`));
  }).catch(showError),
);

async function fileSha256(file) {
  if (file.size <= 64 * 1024 * 1024 && globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }
  const result = await api("/api/folder-file-sha256", { method: "POST", body: file });
  return result.sha256;
}

function askAboutFolderConflict(path, reason) {
  el.conflictPath.textContent = `${path} — ${reason}`;
  el.folderConflict.returnValue = "";
  el.applyToRemaining.checked = false;
  return new Promise(resolve => {
    el.folderConflict.addEventListener("close", () => {
      const action = el.folderConflict.returnValue;
      resolve({ action: action || "skip", applyToRemaining: Boolean(action) && el.applyToRemaining.checked });
    }, { once: true });
    el.folderConflict.showModal();
  });
}

async function uploadComparedFolder(accountId, form, files) {
  const paths = files.map(file => file.webkitRelativePath || file.name);
  const base = `/api/accounts/${accountId}`;
  const remote = await api(`${base}/compare-folder`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: form.get("disk_path"), paths }),
  });
  const skipped = [];
  let remainingAction;
  for (const [index, file] of files.entries()) {
    const path = paths[index];
    const existing = remote[path];
    if (existing === null) {
      form.append("files", file, path);
      continue;
    }
    if (existing.type !== "file") {
      const reason = existing.type === "excluded" ? "Служебный путь" : "По этому пути уже находится папка";
      skipped.push({ file: path, reason });
      continue;
    }
    if (existing.size === file.size && existing.sha256 && (await fileSha256(file)) === existing.sha256.toLowerCase()) {
      skipped.push({ file: path, reason: "Содержимое совпадает" });
      continue;
    }
    let action = remainingAction;
    if (!action) {
      const reason = existing.sha256 || existing.size !== file.size ? "содержимое отличается" : "содержимое не удалось сравнить";
      const decision = await askAboutFolderConflict(path, reason);
      action = decision.action;
      if (decision.applyToRemaining) remainingAction = action;
    }
    if (action === "replace") {
      form.append("files", file, path);
      form.append("replace_files", path);
    } else {
      skipped.push({ file: path, reason: "Перезапись пропущена" });
    }
  }
  const result = form.has("files")
    ? await api(`${base}/upload-folder`, { method: "POST", body: form })
    : { uploaded_count: 0, failed_count: 0, skipped_count: 0, skipped: [] };
  result.skipped_count += skipped.length;
  result.skipped.push(...skipped);
  return result;
}

el.upload.addEventListener("click", () =>
  withBusy(el.upload, async () => {
    const id = selectedAccountId();
    if (!id) throw new Error("Выберите аккаунт.");
    if (!el.file.files.length) throw new Error(uploadMode() === "folder" ? "Выберите папку." : "Выберите файл.");
    if (destination?.accountId !== id) throw new Error("Нажмите «Обзор» и выберите папку на Яндекс.Диске.");
    const form = new FormData();
    form.append("disk_path", destination.path.endsWith("/") ? destination.path : `${destination.path}/`);
    form.append("publish_after_upload", el.publishAfter.checked ? "true" : "false");
    if (uploadMode() === "folder") {
      show({ status: "Сравниваем файлы с Яндекс.Диском…" });
      show(await uploadComparedFolder(id, form, Array.from(el.file.files)));
    } else {
      form.append("overwrite", el.overwrite.checked ? "true" : "false");
      form.append("file", el.file.files[0]);
      show(await api(`/api/accounts/${id}/upload`, {
        method: "POST",
        headers: LOCAL_HEADER,
        body: form,
      }));
    }
  }).catch(showError),
);

for (const modeInput of document.querySelectorAll("input[name='uploadMode']")) {
  modeInput.addEventListener("change", configureUploadPicker);
}

async function boot() {
  try {
    const health = await api("/api/health");
    el.health.textContent = `127.0.0.1 · ${health.version}`;
    configureUploadPicker();
    await refreshAccounts();
  } catch (error) {
    el.health.textContent = "ошибка";
    showError(error);
  }
}

boot();
