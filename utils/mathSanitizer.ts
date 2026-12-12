/**
 * Sanitizer cho công thức toán học (LaTeX -> Word OMML):
 * - Xử lý từng đoạn (<br> / \n / từng ô bảng) độc lập để 1 dấu $$ lỗi không nuốt các dòng sau.
 * - Sửa các chuỗi "Suy ra AD = \frac{1}{2}AB $$" hoặc "$Suy ra$ HK = \frac{1}{2}x$$".
 * - Đảm bảo 100% công thức $...$ / $$...$$ luôn có khoảng trắng đúng chuẩn với chữ tiếng Việt xung quanh.
 */

const repairRacToFracLocal = (input: string): string => {
  if (!input) return '';
  let s = input;
  s = s.replace(/[\x0C\f]rac/g, '\\frac').replace(/[\x0C\f]/g, '');
  s = s.replace(/\x08acksim\b/g, '\\backsim').replace(/\x08/g, '');
  s = s.replace(/(?<!\\f|\\|f)rac\{([^{}]+)\}\{([^{}]+)\}/g, '\\frac{$1}{$2}');
  s = s.replace(/(?<![a-zA-Z\\])rac([a-zA-Z])([a-zA-Z])(?=[^\w{]|$)/g, '\\frac{$1}{$2}');
  s = s.replace(/(?<![a-zA-Z\\])rac(-?\d+)/g, (match, digits) => {
    const isNeg = digits.startsWith('-');
    const d = isNeg ? digits.slice(1) : digits;
    const prefix = isNeg ? '-' : '';
    if (d.length === 2) return `\\frac{${prefix}${d[0]}}{${d[1]}}`;
    if (d.length === 3) return `\\frac{${prefix}${d[0]}}{${d.slice(1)}}`;
    if (d.length === 4) return `\\frac{${prefix}${d.slice(0, 2)}}{${d.slice(2)}}`;
    return match;
  });
  return s;
};

const VIET_PROSE_LEADIN_RE = /^([\s\*\-\+•_]*(?:\*\*)?(?:(?:[a-e]\)|[1-9]\.)\s*(?:\*\*)?\s*)?(?:Vì\s*vậy|Suy\s*ra|Do\s*đó|Từ\s*đó|Khi\s*đó|Ta\s*có|Vậy|Nên|Vì|Mà|Hay|Hoặc|Suy|Với|Theo\s*giả\s*thiết|Theo\s*định\s*l[íý]\s*[^,:]*?có)\b\s*[:,]?\s*)/i;
const HAS_LATEX_CMD_RE = /\\(?:frac|dfrac|tfrac|sqrt|cdot|times|div|pm|perp|parallel|nparallel|le|leq|leqslant|ge|geq|geqslant|ne|neq|approx|backsim|backsimeq|sim|simeq|cong|equiv|propto|angle|measuredangle|widehat|triangle|Delta|vec|overrightarrow|mathbb|in|notin|subset|subseteq|cup|cap|Rightarrow|Leftrightarrow|implies|iff|therefore|because)/;

const unwrapVietnameseWordOnlyMath = (seg: string): string => {
  if (!seg.includes('$')) return seg;
  const tokens = seg.split(/(\$\$[^\n\r]+?\$\$|\$[^\$\n\r]+?\$)/g);
  for (let i = 1; i < tokens.length; i += 2) {
    const inner = tokens[i].replace(/^\$+|\$+$/g, '').trim();
    if (/^(?:Suy\s*ra|Do\s*đó|Từ\s*đó|Khi\s*đó|Ta\s*có|Vì\s*vậy|Vậy|Nên|Vì|Mà)$/i.test(inner)) {
      tokens[i] = ` ${inner} `;
    }
  }
  return tokens.join('');
};

const ensureSpacingInSingleSegment = (seg: string): string => {
  if (!seg || !seg.includes('$')) return seg;

  const tokens = seg.split(/(\$\$[^\n\r]+?\$\$|\$[^\$\n\r]+?\$)/g);
  for (let i = 0; i < tokens.length; i++) {
    if (i % 2 === 1) {
      if (tokens[i].startsWith('$$') && tokens[i].endsWith('$$')) {
        const inner = tokens[i].slice(2, -2).trim();
        tokens[i] = inner ? `$$${inner}$$` : '';
      } else if (tokens[i].startsWith('$') && tokens[i].endsWith('$')) {
        const inner = tokens[i].slice(1, -1).trim();
        tokens[i] = inner ? `$${inner}$` : '';
      }

      if (tokens[i]) {
        const prev = tokens[i - 1] || '';
        const next = tokens[i + 1] || '';
        if (/[a-zA-Z0-9À-ỹ\),;:]$/.test(prev)) {
          tokens[i - 1] = `${prev} `;
        }
        if (/^[a-zA-Z0-9À-ỹ\(]/.test(next)) {
          tokens[i + 1] = ` ${next}`;
        } else if (next === '' && i + 2 < tokens.length && tokens[i + 2]) {
          tokens[i + 1] = ' ';
        }
      }
    } else if (tokens[i]) {
      let t = tokens[i];
      t = t.replace(/([à-ỹÀ-Ỹ][a-zA-Z]{0,2}?)([xyzabtuv]\^[0-9a-zA-Z{}]+|\d+[xyzabtuv]\b)/g, '$1 $2');
      tokens[i] = t;
    }
  }
  return tokens.join('').replace(/[ \t]{2,}/g, ' ');
};

const sanitizeSingleMathSegment = (rawSeg: string): string => {
  if (!rawSeg || !rawSeg.trim()) return rawSeg;

  if (/^\s*\|?\s*:?-{2,}:?(?:\s*\|\s*:?-{2,}:?)*\s*\|?\s*$/.test(rawSeg)) {
    return rawSeg;
  }

  let seg = repairRacToFracLocal(rawSeg);
  seg = unwrapVietnameseWordOnlyMath(seg);
  seg = seg.replace(/^\s*\$\s*(Suy\s*ra|Do\s*đó|Từ\s*đó|Khi\s*đó|Ta\s*có|Vậy|Nên|Vì|Mà)\s*\$?\s*/i, '$1 ');

  const dblMatches = seg.match(/\$\$/g) || [];
  if (dblMatches.length % 2 === 1) {
    const trailingDbl = seg.match(/^(.*?)\$\$([.,;:!?)\s]*)$/);
    if (trailingDbl) {
      const before = trailingDbl[1];
      const punct = trailingDbl[2] || '';
      const singleDollarCount = (before.match(/\$/g) || []).length;

      if (singleDollarCount % 2 === 1) {
        seg = `${before}$${punct}`;
      } else if (singleDollarCount === 0 && (HAS_LATEX_CMD_RE.test(before) || /=/.test(before))) {
        const leadMatch = before.match(VIET_PROSE_LEADIN_RE);
        if (leadMatch && leadMatch[1] && before.slice(leadMatch[1].length).trim()) {
          const lead = leadMatch[1].replace(/\s+$/, '') + ' ';
          const mathExpr = before.slice(leadMatch[1].length).trim();
          seg = `${lead}$${mathExpr}$${punct}`;
        } else {
          const splitExprMatch = before.match(/^(.*?[à-ỹÀ-Ỹ]\s+)((?:[A-Z][A-Za-z0-9_]*(?:\s*[=<>≤≥≠]|)|\d+|\\frac|\\sqrt)[\s\S]*)$/);
          if (splitExprMatch) {
            seg = `${splitExprMatch[1]}$${splitExprMatch[2].trim()}$${punct}`;
          } else {
            seg = `$${before.trim()}$${punct}`;
          }
        }
      } else {
        seg = `${before}${punct}`;
      }
    } else {
      const leadingDbl = seg.match(/^([\s\*\-\+•]*)\$\$([\s\S]+)$/);
      if (leadingDbl && (HAS_LATEX_CMD_RE.test(leadingDbl[2]) || /=/.test(leadingDbl[2]))) {
        const trailingPunct = leadingDbl[2].match(/([.,;:!?)\s]*)$/)?.[1] || '';
        const body = trailingPunct ? leadingDbl[2].slice(0, -trailingPunct.length) : leadingDbl[2];
        seg = `${leadingDbl[1]}$${body.trim()}$${trailingPunct}`;
      } else {
        seg = seg.replace(/\$\$/, '');
      }
    }
  }

  const nonDbl = seg.replace(/\$\$/g, '');
  const singleCount = (nonDbl.match(/\$/g) || []).length;
  if (singleCount % 2 === 1) {
    const endSingle = seg.match(/^(.*?)\$([.,;:!?)\s]*)$/);
    if (endSingle && !endSingle[1].endsWith('$')) {
      const before = endSingle[1];
      const punct = endSingle[2] || '';
      const leadMatch = before.match(VIET_PROSE_LEADIN_RE);
      if (leadMatch && before.slice(leadMatch[1].length).trim() && !before.slice(leadMatch[1].length).includes('$')) {
        const lead = leadMatch[1].replace(/\s+$/, '') + ' ';
        seg = `${lead}$${before.slice(leadMatch[1].length).trim()}$${punct}`;
      } else if (HAS_LATEX_CMD_RE.test(before) && !before.includes('$')) {
        seg = `$${before.trim()}$${punct}`;
      } else if (before.includes('$')) {
        const lastIdx = before.lastIndexOf('$');
        const tailAfter = before.slice(lastIdx + 1);
        if (!HAS_LATEX_CMD_RE.test(tailAfter) && !/[=^_{}\\]/.test(tailAfter)) {
          seg = `${before}${punct}`;
        }
      }
    } else {
      const openSingle = seg.match(/^(.*?)\$([^\$]+)$/);
      if (openSingle && (HAS_LATEX_CMD_RE.test(openSingle[2]) || /[=+\-*/^_]/.test(openSingle[2]))) {
        const bodyPunct = openSingle[2].match(/([.,;:!?\s]*)$/)?.[1] || '';
        const mathBody = bodyPunct ? openSingle[2].slice(0, -bodyPunct.length) : openSingle[2];
        seg = `${openSingle[1]}$${mathBody.trim()}$${bodyPunct}`;
      }
    }
  }

  if (HAS_LATEX_CMD_RE.test(seg)) {
    const parts = seg.split(/(\$\$[^\n\r]+?\$\$|\$[^\$\n\r]+?\$)/g);
    for (let i = 0; i < parts.length; i += 2) {
      let plain = parts[i];
      if (!plain || !HAS_LATEX_CMD_RE.test(plain)) continue;
      const leadMatch = plain.match(VIET_PROSE_LEADIN_RE);
      if (leadMatch && HAS_LATEX_CMD_RE.test(plain.slice(leadMatch[1].length)) && !/[à-ỹÀ-Ỹ]{2,}/.test(plain.slice(leadMatch[1].length).replace(/\\text\{[^}]*\}/g, ''))) {
        const lead = leadMatch[1].replace(/\s+$/, '') + ' ';
        const expr = plain.slice(leadMatch[1].length);
        const tailPunct = expr.match(/([.,;:!?\s]*)$/)?.[1] || '';
        const coreExpr = tailPunct ? expr.slice(0, -tailPunct.length) : expr;
        if (coreExpr.trim()) {
          parts[i] = `${lead}$${coreExpr.trim()}$${tailPunct}`;
          continue;
        }
      }
      plain = plain.replace(/((?:[A-Za-z0-9_]+\s*=\s*)*-?\\(?:frac\{[^{}]+\}\{[^{}]+\}|sqrt(?:\[[^\]]*\])?\{[^{}]+\})(?:\s*[=+\-*\/;]\s*(?:[A-Za-z0-9_]*\\(?:frac\{[^{}]+\}\{[^{}]+\}|sqrt(?:\[[^\]]*\])?\{[^{}]+\})|[A-Za-z0-9_]+))*)/g, (m) => {
        return `$${m.trim()}$`;
      });
      parts[i] = plain;
    }
    seg = parts.join('');
  }

  seg = ensureSpacingInSingleSegment(seg);
  return seg;
};

export const sanitizeMathAcrossText = (text: string): string => {
  if (!text) return '';

  const multiLineBlocks: string[] = [];
  let protectedText = text.replace(/\$\$\s*(\\begin\{(?:cases|aligned|matrix|bmatrix|pmatrix)\}[\s\S]*?\\end\{(?:cases|aligned|matrix|bmatrix|pmatrix)\})\s*\$\$/g, (_m, inner) => {
    const idx = multiLineBlocks.length;
    multiLineBlocks.push(`$$${inner.trim()}$$`);
    return `__MATH_BLOCK_${idx}__`;
  });

  const lines = protectedText.split(/\r?\n/);
  const outLines = lines.map(line => {
    if (!line.trim()) return line;

    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      if (/^\|\s*:?-{2,}:?(?:\s*\|\s*:?-{2,}:?)*\s*\|$/.test(line.trim())) {
        return line;
      }
      const cells: string[] = [];
      let cur = '';
      let inM = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '$') inM = !inM;
        if (ch === '|' && !inM) {
          cells.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur);

      return cells.map((cell, cIdx) => {
        if (cIdx === 0 || cIdx === cells.length - 1) return cell;
        const brParts = cell.split(/(<br\s*\/?>)/gi);
        const sanitizedCell = brParts.map((part, pIdx) => (pIdx % 2 === 1 ? part : sanitizeSingleMathSegment(part))).join('');
        return ` ${sanitizedCell.trim()} `;
      }).join('|').replace(/^ \|/, '|').replace(/\| $/, '|');
    }

    const brParts = line.split(/(<br\s*\/?>)/gi);
    return brParts.map((part, pIdx) => (pIdx % 2 === 1 ? part : sanitizeSingleMathSegment(part))).join('');
  });

  let finalOut = outLines.join('\n');
  multiLineBlocks.forEach((blk, idx) => {
    finalOut = finalOut.replace(`__MATH_BLOCK_${idx}__`, blk);
  });

  return finalOut;
};
