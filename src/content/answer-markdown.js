var PaperChatMarkdown = (() => {
  const parser = markdownit({ html: false, breaks: true });
  PaperChatMarkup.extend(parser);
  const elements = new Set([
    "p", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "em", "s",
    "ul", "ol", "li", "blockquote", "table", "thead", "tbody", "tr", "th", "td", "details", "summary",
  ]);

  const inlineExtensions = { chat_mark: "mark", chat_sub: "sub", chat_sup: "sup", chat_kbd: "kbd" };

  function render(markdown, root, element, citation, openLink) {
    const footnotes = new Map();
    const noteRefs = new Map();
    const scrollTo = node => node?.scrollIntoView({ block: "nearest" });
    let sentence = 0;
    let sentenceEnded = false;
    function appendText(text, parent) {
      for (const part of text.split(/(\[S\d+\])/g)) {
        if (!part || citation(part, parent, sentence)) continue;
        for (const fragment of part.split(/([。！？!?]+|\.(?=\s|$))/)) {
          if (/^[。！？!?.]+$/.test(fragment)) {
            sentenceEnded = true;
          } else if (/[\p{L}\p{N}]/u.test(fragment) && sentenceEnded) {
            sentence++;
            sentenceEnded = false;
          }
        }
        parent.append(root.ownerDocument.createTextNode(part));
      }
    }

    function appendTokens(tokens, parent) {
      const stack = [parent];
      for (const token of tokens) {
        const current = stack.at(-1);
        if (token.block && token.nesting === 1 && ["p", "li", "td", "th", "h1", "h2", "h3", "h4", "h5", "h6"].includes(token.tag)) {
          sentence++;
          sentenceEnded = false;
        }
        if (token.type === "inline") {
          let children = token.children;
          const item = current.localName === "li" ? current
            : current.localName === "p" && current.parentElement?.localName === "li" ? current.parentElement : null;
          const first = children[0];
          const atItemStart = item && (!item.firstChild || (current.localName === "p" && item.firstChild === current));
          const marker = atItemStart && first?.type === "text" && first.content.match(/^\[([ xX])\][ \t]+/);
          if (marker) {
            item.classList.add("task-list-item");
            const check = element("input", "", current, {
              type: "checkbox", class: "task-check", disabled: "disabled",
              "aria-label": marker[1] === " " ? "未完成" : "已完成",
            });
            check.checked = marker[1] !== " ";
            children = [{ ...first, content: first.content.slice(marker[0].length) }, ...children.slice(1)];
          }
          appendTokens(children, current);
        } else if (token.type === "text" || token.type === "text_special") {
          appendText(token.content, current);
        } else if (Object.hasOwn(inlineExtensions, token.type)) {
          element(inlineExtensions[token.type], token.content, current);
        } else if (token.type === "chat_math" || token.type === "chat_math_block") {
          PaperChatMarkup.math(token.content, current, element, token.type === "chat_math_block", token.markup);
        } else if (token.type === "footnote_ref" || token.type === "footnote_anchor") {
          const { id, subId } = token.meta;
          const key = id + ":" + subId;
          const back = token.type === "footnote_anchor";
          const button = element("button", back ? "↩" : String(id + 1), back ? current : element("sup", "", current), {
            type: "button", class: "footnote-link", "aria-label": back ? "返回脚注引用" : `脚注 ${id + 1}`,
          });
          if (!back) noteRefs.set(key, button);
          button.onclick = () => scrollTo(back ? noteRefs.get(key) : footnotes.get(id));
        } else if (token.type === "code_inline") {
          element("code", token.content, current);
        } else if (token.type === "fence" || token.type === "code_block") {
          element("code", token.content, element("pre", "", current));
        } else if (token.type === "softbreak" || token.type === "hardbreak" || token.type === "hr") {
          element(token.type === "hr" ? "hr" : "br", "", current);
        } else if (token.type === "image") {
          appendText(token.content, current);
        } else if (token.nesting === -1) {
          stack.pop();
        } else if (token.nesting === 1) {
          let child = current;
          if (token.type === "footnote_block_open") {
            child = element("ol", "", current, { class: "footnotes", "aria-label": "脚注" });
          } else if (token.type === "footnote_open") {
            child = element("li", "", current);
            footnotes.set(token.meta.id, child);
          } else if (token.type === "link_open") {
            const href = token.attrGet("href");
            if (/^https?:\/\//i.test(href || "")) {
              child = element("a", "", current, { href });
              child.onclick = event => {
                event.preventDefault();
                openLink(href);
              };
            }
          } else if (!token.hidden && elements.has(token.tag)) {
            child = element(token.tag, "", current);
            const start = token.tag === "ol" && token.attrGet("start");
            if (start) child.setAttribute("start", start);
            if (token.tag === "details" && token.attrGet("open")) child.setAttribute("open", "open");
          }
          stack.push(child);
        }
      }
    }

    appendTokens(parser.parse(markdown, {}), root);
  }

  return { render };
})();
