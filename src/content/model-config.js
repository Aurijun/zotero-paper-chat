var PaperChatConfig = (() => {
  const PREF = "extensions.paper-chat.";
  const KEY_ORIGIN = "https://paper-chat.local.invalid";
  const KEY_REALM = "Zotero Paper Chat";

  function getEndpoint(value) {
    let url;
    try {
      url = new URL(value.trim());
    } catch {
      throw new Error("请输入有效的 API 地址。");
    }
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(local && url.protocol === "http:"))
        || url.username || url.password || url.search || url.hash) {
      throw new Error("API 地址须使用 HTTPS。本机地址可使用 HTTP。请移除地址中的凭据、查询参数和锚点。");
    }
    url.pathname = url.pathname.replace(/\/+$/, "");
    if (!url.pathname.endsWith("/chat/completions")) {
      url.pathname += "/chat/completions";
    }
    return url.href;
  }

  function read() {
    return {
      address: Zotero.Prefs.get(PREF + "address", true) || "https://api.openai.com/v1",
      model: Zotero.Prefs.get(PREF + "model", true) || "",
    };
  }

  async function savedKey(endpoint) {
    return (await Services.logins.searchLoginsAsync({ origin: KEY_ORIGIN, httpRealm: KEY_REALM }))
      .find(login => login.username === endpoint);
  }

  async function storeKey(endpoint, key) {
    const previous = await savedKey(endpoint);
    if (!key) {
      if (previous) Services.logins.removeLogin(previous);
      return;
    }
    const login = Cc["@mozilla.org/login-manager/loginInfo;1"].createInstance(Ci.nsILoginInfo);
    login.init(KEY_ORIGIN, null, KEY_REALM, endpoint, key, "", "");
    if (previous) Services.logins.modifyLogin(previous, login);
    else await Services.logins.addLoginAsync(login);
  }

  function saveModel(model) {
    const value = model.trim();
    if (!value) throw new Error("请填写模型名称。");
    if (read().model !== value) Zotero.Prefs.set(PREF + "model", value, true);
  }

  function observeModel(listener) {
    const name = PREF + "model";
    const observer = { observe: () => listener(read().model) };
    Services.prefs.addObserver(name, observer);
    return () => Services.prefs.removeObserver(name, observer);
  }

  async function save(address, model, key) {
    const endpoint = getEndpoint(address);
    if (!model.trim()) throw new Error("请填写模型名称。");
    if (key.trim()) await storeKey(endpoint, key.trim());
    Zotero.Prefs.set(PREF + "address", address.trim(), true);
    saveModel(model);
    return endpoint;
  }

  return { read, getEndpoint, savedKey, storeKey, save, saveModel, observeModel };
})();
