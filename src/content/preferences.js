(() => {
  function init(event) {
    if (event.target.id !== "paper-chat-settings-content") return;
    document.removeEventListener("load", init, true);
    const pane = event.target;
    const form = pane.querySelector("#paper-chat-model-form");
    const address = pane.querySelector("#paper-chat-address");
    const model = pane.querySelector("#paper-chat-model");
    const key = pane.querySelector("#paper-chat-key");
    const save = pane.querySelector("#paper-chat-model-save");
    const remove = pane.querySelector("#paper-chat-key-remove");
    const status = pane.querySelector("#paper-chat-settings-status");
    const keyHelp = pane.querySelector("#paper-chat-key-help");
    const stored = PaperChatConfig.read();
    address.value = stored.address;
    model.value = stored.model;
    const unobserve = PaperChatConfig.observeModel(value => {
      model.value = value;
    });
    pane.addEventListener("unload", unobserve, { once: true });
    let keyCheck = 0;

    function report(message, error = false) {
      status.textContent = message;
      status.dataset.error = String(error);
    }

    async function refreshKey() {
      const check = ++keyCheck;
      remove.disabled = true;
      key.placeholder = "输入 API Key";
      keyHelp.textContent = "密钥按 API 地址保存在 Zotero 的登录管理器中。";
      try {
        const endpoint = PaperChatConfig.getEndpoint(address.value);
        const login = await PaperChatConfig.savedKey(endpoint);
        if (check !== keyCheck) return;
        remove.disabled = !login;
        if (login) {
          key.placeholder = "********";
          keyHelp.textContent = "已保存密钥。输入新密钥可替换，保存其他设置时会保留原密钥。";
        }
      } catch {
        // Saving reports validation or credential errors for the active fields.
      }
    }

    async function update(action, message) {
      keyCheck++;
      save.disabled = remove.disabled = true;
      for (const field of [address, model, key]) field.disabled = true;
      try {
        await action();
        key.value = "";
        report(message);
      } catch (error) {
        report(error.message, true);
      } finally {
        for (const field of [address, model, key]) field.disabled = false;
        save.disabled = false;
        await refreshKey();
      }
    }

    address.addEventListener("input", () => {
      report("");
      void refreshKey();
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      void update(() => PaperChatConfig.save(address.value, model.value, key.value), "设置已保存。");
    });
    remove.addEventListener("click", () => {
      void update(() => PaperChatConfig.storeKey(PaperChatConfig.getEndpoint(address.value), ""), "已删除此地址的密钥。");
    });
    void refreshKey();
  }

  document.addEventListener("load", init, true);
})();

