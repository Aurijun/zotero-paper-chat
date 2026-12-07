var PaperChatMarkup = (() => {
  const mathNS = "http://www.w3.org/1998/Math/MathML";
  const mathTags = new Set(("math semantics mrow mi mn mo mtext mspace ms mfrac msqrt mroot "
    + "msub msup msubsup munder mover munderover mtable mtr mtd menclose mpadded mstyle mphantom mmultiscripts mprescripts none").split(" "));
  const mathAttrs = new Set(("display mathvariant stretchy symmetric fence separator accent accentunder "
    + "lspace rspace minsize maxsize width height depth voffset lquote rquote linethickness "
    + "columnalign rowalign columnspacing rowspacing columnlines rowlines frame notation displaystyle scriptlevel "
    + "mathsize mathcolor movablelimits largeop form align columnspan rowspan").split(" "));

  function extend(parser) {
    parser.use(markdownitFootnote);
    parser.inline.ruler.before("escape", "paper_chat_extension", (state, silent) => {
      const start = state.pos;
      const first = state.src[start];
      if (!"=~^<$\\".includes(first)) return false;
      const source = state.src.slice(start, Math.min(state.posMax, start + 4100));
      let rule;
      if (first === "=") rule = ["chat_mark", /^==(?![=\s])([^\n=]+?)==(?!=)/];
      if (first === "~") rule = ["chat_sub", /^~([^~\s]+)~(?!~)/];
      if (first === "^") rule = ["chat_sup", /^\^([^\^\s]+)\^(?!\^)/];
      if (first === "<") rule = ["chat_kbd", /^<kbd>([^<>\n]+)<\/kbd>/i];
      if (first === "$") rule = ["chat_math", /^\$(?![$\s])((?:\\.|[^$\\\n])+?)\$(?![\d$])/];
      if (first === "\\") rule = ["chat_math", /^\\\(([^\n]+?)\\\)/];
      const match = rule && source.match(rule[1]);
      if (!match || !match[1].trim() || (first === "$" && /\s$/.test(match[1]))) return false;
      if (!silent) {
        const token = state.push(rule[0], "", 0);
        token.content = match[1];
        token.markup = match[0];
      }
      state.pos += match[0].length;
      return true;
    });

    const lineAt = (state, line) => state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]);
    parser.block.ruler.before("fence", "paper_chat_math_block", (state, start, end, silent) => {
      if (state.sCount[start] - state.blkIndent >= 4) return false;
      const match = lineAt(state, start).match(/^(\$\$|\\\[)(.*)$/);
      if (!match) return false;
      const close = match[1] === "$$" ? "$$" : "\\]";
      let last = start;
      const body = [match[2]];
      while (!body.at(-1).trimEnd().endsWith(close)) {
        if (++last >= end || last - start > 60) return false;
        body.push(lineAt(state, last));
      }
      body[body.length - 1] = body.at(-1).trimEnd().slice(0, -close.length);
      const formula = body.join("\n").trim();
      if (!formula || formula.length > 4096) return false;
      if (silent) return true;
      const token = state.push("chat_math_block", "", 0);
      token.content = formula;
      token.map = [start, last + 1];
      state.line = last + 1;
      return true;
    }, { alt: ["paragraph", "reference", "blockquote", "list"] });

    const detailsOpen = /^<details( open)?\s*>$/i;
    parser.block.ruler.before("html_block", "paper_chat_details", (state, start, end, silent) => {
      if (state.sCount[start] - state.blkIndent >= 4) return false;
      const match = lineAt(state, start).trim().match(detailsOpen);
      if (!match) return false;
      let body = start + 1;
      while (body < end && !lineAt(state, body).trim()) body++;
      const summary = body < end && lineAt(state, body).trim().match(/^<summary>([^<>]+)<\/summary>$/i);
      if (!summary) return false;

      let depth = 1;
      let fence;
      let last = body + 1;
      for (; last < end; last++) {
        const line = lineAt(state, last).trim();
        const fenceMatch = line.match(/^(`{3,}|~{3,})(.*)$/);
        if (fenceMatch) {
          const marker = fenceMatch[1];
          if (!fence) fence = marker;
          else if (marker[0] === fence[0] && marker.length >= fence.length && !fenceMatch[2].trim()) fence = null;
          continue;
        }
        if (fence) continue;
        if (detailsOpen.test(line)) depth++;
        if (/^<\/details\s*>$/i.test(line) && --depth === 0) break;
      }
      if (last === end) return false;
      if (silent) return true;
      const token = state.push("chat_details_open", "details", 1);
      if (match[1]) token.attrSet("open", "open");
      state.push("chat_summary_open", "summary", 1);
      const title = state.push("inline", "", 0);
      title.content = summary[1];
      title.children = [];
      state.push("chat_summary_close", "summary", -1);
      const previousEnd = state.lineMax;
      try {
        state.lineMax = last;
        state.md.block.tokenize(state, body + 1, last);
      } finally {
        state.lineMax = previousEnd;
      }
      state.push("chat_details_close", "details", -1);
      state.line = last + 1;
      return true;
    }, { alt: ["paragraph", "reference", "blockquote", "list"] });
  }

  function math(formula, parent, element, display, fallback) {
    const doc = parent.ownerDocument;
    const container = element(display ? "div" : "span", "", parent, { class: display ? "math-display" : "math-inline" });
    try {
      const output = katex.renderToString(formula, {
        output: "mathml", displayMode: display, throwOnError: true, trust: false, maxExpand: 200, maxSize: 20,
      });
      const parser = new doc.defaultView.DOMParser();
      const parsed = parser.parseFromString(output, "application/xml");
      const source = parsed.getElementsByTagNameNS(mathNS, "math")[0];
      if (!source) throw new Error("Missing MathML output");
      // Only connect MathML elements and the layout attributes we use.
      function copy(node, parentNode) {
        if (node.nodeType === 3) {
          parentNode.append(doc.createTextNode(node.nodeValue));
        } else if (node.namespaceURI === mathNS && mathTags.has(node.localName)) {
          const safe = doc.createElementNS(mathNS, node.localName);
          for (const attr of node.attributes) {
            if (!attr.namespaceURI && mathAttrs.has(attr.localName)) safe.setAttribute(attr.localName, attr.value);
          }
          for (const child of node.childNodes) copy(child, safe);
          parentNode.append(safe);
        }
      }
      copy(source, container);
    } catch {
      element("code", fallback || formula, container);
    }
  }

  return { extend, math };
})();
