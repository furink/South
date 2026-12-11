// ═══════════════════════════════════════════════════════════════════════════
// Renderizador Markdown Seguro para Comms Ao Vivo (Onda 4.5.3)
// Zero dependências externas · 100% sanitizado contra XSS · Deep-links IDE
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  const FILE_PATH_REGEX = /\b((?:src|scripts|tests|extensions|project_docs|\.agents)\/[A-Za-z0-9_.\-/]+\.[A-Za-z0-9]+)(?::(\d+))?\b/g;

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizarCaminhoFileUri(href) {
    let raw = String(href || '').trim();
    if (!/^file:\/\//i.test(raw)) return null;
    raw = raw.replace(/^file:\/{2,3}/i, '');
    try {
      raw = decodeURIComponent(raw);
    } catch {}
    let line = 1;
    const hashLine = raw.match(/#L(\d+)(?:-L\d+)?$/i);
    if (hashLine) {
      line = Number(hashLine[1]) || 1;
      raw = raw.slice(0, hashLine.index);
    } else {
      const colonLine = raw.match(/:(\d+)$/);
      if (colonLine) {
        line = Number(colonLine[1]) || 1;
        raw = raw.slice(0, colonLine.index);
      }
    }
    raw = raw.replace(/\\/g, '/');
    const relMatch = raw.match(/(?:^|\/)((?:src|scripts|tests|extensions|project_docs|\.agents)\/.+)$/);
    return {
      filePath: relMatch ? relMatch[1] : raw,
      line
    };
  }

  function formatarInline(textoEscapado) {
    if (!textoEscapado) return '';
    const inlineCodes = [];
    let s = textoEscapado.replace(/`([^`\n]+)`/g, (_m, code) => {
      const idx = inlineCodes.length;
      inlineCodes.push(`<code class="md-inline-code">${code}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });

    // Links Markdown [label](url) — suporta file:/// (deep-link IDE) e https:// seguros
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, urlRaw) => {
      const url = urlRaw.replace(/&amp;/g, '&');
      const fileInfo = normalizarCaminhoFileUri(url);
      if (fileInfo) {
        return `<button type="button" class="live-file-link" data-file-path="${escHtml(fileInfo.filePath)}" data-file-line="${fileInfo.line}" title="Abrir arquivo no editor">${label}</button>`;
      }
      if (/^https?:\/\//i.test(url)) {
        return `<a class="md-ext-link" href="${escHtml(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
      }
      // Bloqueia javascript:, data:, vbscript: etc.
      return label;
    });

    // Negrito e itálico
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');

    // Deep-links automáticos em caminhos de arquivo fora de tags HTML já criadas
    s = s.replace(/(<[^>]+>)|([^<]+)/g, (seg, tag, txt) => {
      if (tag) return tag;
      return txt.replace(FILE_PATH_REGEX, (_full, filePath, line) => {
        const lineNum = line ? Number(line) : 1;
        const label = line ? `${filePath}:${lineNum}` : filePath;
        return `<button type="button" class="live-file-link" data-file-path="${escHtml(filePath)}" data-file-line="${lineNum}" title="Abrir no editor">${label}</button>`;
      });
    });

    s = s.replace(/\u0000CODE(\d+)\u0000/g, (_m, idx) => inlineCodes[Number(idx)] || '');
    return s;
  }

  function renderizarTabela(linhasTabela) {
    const parseRow = (line) =>
      line
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());

    const headers = parseRow(linhasTabela[0]);
    const bodyRows = linhasTabela.slice(2).map(parseRow);
    const thead = `<thead><tr>${headers.map((h) => `<th>${formatarInline(escHtml(h))}</th>`).join('')}</tr></thead>`;
    const tbody = `<tbody>${bodyRows
      .map((row) => `<tr>${headers.map((_h, i) => `<td>${formatarInline(escHtml(row[i] ?? ''))}</td>`).join('')}</tr>`)
      .join('')}</tbody>`;
    return `<div class="md-table-wrap"><table class="md-table">${thead}${tbody}</table></div>`;
  }

  function renderizarMarkdownChat(markdownTexto) {
    const raw = String(markdownTexto ?? '').replace(/\r\n/g, '\n');
    if (!raw.trim()) return '';

    // 1. Extrai blocos de código cercados (```lang ... ```) antes do parsing de linha
    const codeBlocks = [];
    const textoSemCode = raw.replace(/```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g, (_m, lang, code) => {
      const idx = codeBlocks.length;
      const cleanCode = code.replace(/\n$/, '');
      const langLabel = lang ? `<span class="md-code-lang">${escHtml(lang)}</span>` : '<span class="md-code-lang">código</span>';
      codeBlocks.push(
        `<div class="md-code-block">` +
          `<div class="md-code-head">${langLabel}<button type="button" class="md-copy-btn" data-copy-code="${escHtml(cleanCode)}" title="Copiar trecho">📋 Copiar</button></div>` +
          `<pre><code>${escHtml(cleanCode)}</code></pre>` +
        `</div>`
      );
      return `\n\u0000BLOCK${idx}\u0000\n`;
    });

    const linhas = textoSemCode.split('\n');
    const html = [];
    let i = 0;

    while (i < linhas.length) {
      const linha = linhas[i];
      const trim = linha.trim();

      if (!trim) {
        i++;
        continue;
      }

      const blockMatch = trim.match(/^\u0000BLOCK(\d+)\u0000$/);
      if (blockMatch) {
        html.push(codeBlocks[Number(blockMatch[1])] || '');
        i++;
        continue;
      }

      // Separador horizontal
      if (/^([-*_])\1{2,}$/.test(trim)) {
        html.push('<hr class="md-hr" />');
        i++;
        continue;
      }

      // Títulos # .. ####
      const hMatch = trim.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        const nivel = hMatch[1].length;
        html.push(`<h${nivel} class="md-h md-h${nivel}">${formatarInline(escHtml(hMatch[2]))}</h${nivel}>`);
        i++;
        continue;
      }

      // Citações >
      if (trim.startsWith('>')) {
        const quoteLines = [];
        while (i < linhas.length && linhas[i].trim().startsWith('>')) {
          quoteLines.push(linhas[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        html.push(`<blockquote class="md-quote">${quoteLines.map((l) => formatarInline(escHtml(l))).join('<br />')}</blockquote>`);
        continue;
      }

      // Tabelas Markdown
      if (
        trim.includes('|') &&
        i + 1 < linhas.length &&
        /^\|?[\s:-]+\|[\s|:-]*$/.test(linhas[i + 1].trim())
      ) {
        const tableLines = [linhas[i], linhas[i + 1]];
        i += 2;
        while (i < linhas.length && linhas[i].trim().includes('|') && linhas[i].trim() !== '') {
          tableLines.push(linhas[i]);
          i++;
        }
        html.push(renderizarTabela(tableLines));
        continue;
      }

      // Listas não ordenadas (- ou *)
      if (/^[-*+]\s+/.test(trim)) {
        const items = [];
        while (i < linhas.length && /^[-*+]\s+/.test(linhas[i].trim())) {
          items.push(linhas[i].trim().replace(/^[-*+]\s+/, ''));
          i++;
        }
        html.push(`<ul class="md-list">${items.map((it) => `<li>${formatarInline(escHtml(it))}</li>`).join('')}</ul>`);
        continue;
      }

      // Listas ordenadas (1. )
      if (/^\d+\.\s+/.test(trim)) {
        const items = [];
        while (i < linhas.length && /^\d+\.\s+/.test(linhas[i].trim())) {
          items.push(linhas[i].trim().replace(/^\d+\.\s+/, ''));
          i++;
        }
        html.push(`<ol class="md-list md-list-ordered">${items.map((it) => `<li>${formatarInline(escHtml(it))}</li>`).join('')}</ol>`);
        continue;
      }

      // Parágrafo comum (agrupa linhas consecutivas até linha vazia ou bloco especial)
      const pLines = [];
      while (
        i < linhas.length &&
        linhas[i].trim() !== '' &&
        !/^\u0000BLOCK\d+\u0000$/.test(linhas[i].trim()) &&
        !/^#{1,4}\s+/.test(linhas[i].trim()) &&
        !/^>/.test(linhas[i].trim()) &&
        !/^[-*+]\s+/.test(linhas[i].trim()) &&
        !/^\d+\.\s+/.test(linhas[i].trim()) &&
        !/^([-*_])\1{2,}$/.test(linhas[i].trim())
      ) {
        pLines.push(linhas[i]);
        i++;
      }
      html.push(`<p class="md-p">${pLines.map((l) => formatarInline(escHtml(l))).join('<br />')}</p>`);
    }

    return html.join('');
  }

  root.GruppeMarkdown = {
    escHtml,
    normalizarCaminhoFileUri,
    renderizarMarkdownChat
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
