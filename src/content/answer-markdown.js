var PaperChatMarkdown = (() => {
  const parser = markdownit({ html: false, breaks: true });
  const elements = new Set([
    "p", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "em", "s",
    "ul", "ol", "li", "blockquote", "table", "thead", "tbody", "tr", "th", "td",
  ]);

  function render(markdown, root, element, citation, openLink) {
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
          appendTokens(token.children, current);
        } else if (token.type === "text" || token.type === "text_special") {
          appendText(token.content, current);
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
          if (token.type === "link_open") {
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
          }
          stack.push(child);
        }
      }
    }

    appendTokens(parser.parse(markdown, {}), root);
  }

  return { render };
})();
