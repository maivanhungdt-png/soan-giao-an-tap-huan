import {
  Math as DocxMath,
  MathFraction,
  MathSuperScript,
  MathSubScript,
  MathSubSuperScript,
  MathRadical,
  MathSum,
  MathIntegral,
  MathBase,
  XmlComponent,
  XmlAttributeComponent
} from 'docx';

class MValAttr extends XmlAttributeComponent<{ val: string }> {
  protected readonly xmlKeys = { val: 'm:val' };
}

class WValAttr extends XmlAttributeComponent<{ val: string }> {
  protected readonly xmlKeys = { val: 'w:val' };
}

class FontAttr extends XmlAttributeComponent<{ ascii: string; hAnsi: string }> {
  protected readonly xmlKeys = { ascii: 'w:ascii', hAnsi: 'w:hAnsi' };
}

class SpacePreserveAttr extends XmlAttributeComponent<{ space: string }> {
  protected readonly xmlKeys = { space: 'xml:space' };
}

class OmmlElement extends XmlComponent {
  constructor(tag: string, ...children: any[]) {
    super(tag);
    for (const c of children) {
      this.root.push(c);
    }
  }
}

class MathTextNode extends XmlComponent {
  constructor(text: string) {
    super('m:t');
    if (/^\s|\s$/.test(text)) {
      this.root.push(new SpacePreserveAttr({ space: 'preserve' }));
    }
    this.root.push(text);
  }
}

class StyledMathRun extends XmlComponent {
  public readonly rawText: string;
  public readonly plainText: boolean;

  constructor(text: string, size = 28, color?: string, plainText = false) {
    super('m:r');
    this.rawText = text;
    this.plainText = plainText;

    if (plainText) {
      this.root.push(
        new OmmlElement('m:rPr', new OmmlElement('m:sty', new MValAttr({ val: 'p' })))
      );
    }

    const wrPrChildren: any[] = [
      new OmmlElement('w:rFonts', new FontAttr({ ascii: 'Cambria Math', hAnsi: 'Cambria Math' })),
      new OmmlElement('w:sz', new WValAttr({ val: String(size) })),
      new OmmlElement('w:szCs', new WValAttr({ val: String(size) }))
    ];
    if (color) {
      wrPrChildren.push(new OmmlElement('w:color', new WValAttr({ val: color })));
    }

    this.root.push(new OmmlElement('w:rPr', ...wrPrChildren));
    this.root.push(new MathTextNode(text));
  }
}

class MathDelimited extends XmlComponent {
  constructor(begChr: string, endChr: string, children: any[]) {
    super('m:d');
    this.root.push(
      new OmmlElement(
        'm:dPr',
        new OmmlElement('m:begChr', new MValAttr({ val: begChr })),
        new OmmlElement('m:endChr', new MValAttr({ val: endChr }))
      )
    );
    this.root.push(new MathBase(children as any));
  }
}

class MathEqArray extends XmlComponent {
  constructor(rows: any[][]) {
    super('m:eqArr');
    for (const rowChildren of rows) {
      this.root.push(new MathBase(rowChildren as any));
    }
  }
}

class MathAccent extends XmlComponent {
  constructor(accentChar: string, children: any[]) {
    super('m:acc');
    this.root.push(
      new OmmlElement('m:accPr', new OmmlElement('m:chr', new MValAttr({ val: accentChar })))
    );
    this.root.push(new MathBase(children as any));
  }
}

class MathOverBar extends XmlComponent {
  constructor(children: any[]) {
    super('m:bar');
    this.root.push(
      new OmmlElement('m:barPr', new OmmlElement('m:pos', new MValAttr({ val: 'top' })))
    );
    this.root.push(new MathBase(children as any));
  }
}

const LITERAL_LBRACE = '\uE001';
const LITERAL_RBRACE = '\uE002';

/**
 * Tìm vị trí đóng ngoặc nhọn tương ứng với ngoặc mở
 */
export function findMatchingBrace(str: string, openIdx: number): number {
  let depth = 0;
  for (let j = openIdx; j < str.length; j++) {
    if (str[j] === '{') depth++;
    else if (str[j] === '}') {
      depth--;
      if (depth === 0) return j;
    }
  }
  return -1;
}

function findMatchingBracket(str: string, openIdx: number): number {
  let depth = 0;
  for (let j = openIdx; j < str.length; j++) {
    if (str[j] === '[') depth++;
    else if (str[j] === ']') {
      depth--;
      if (depth === 0) return j;
    }
  }
  return -1;
}

/**
 * Tiền xử lý chuỗi LaTeX thành dạng chuẩn để phân giải cây OMML
 */
export function cleanLatexSymbols(latexStr: string): string {
  if (!latexStr) return '';
  let s = latexStr.replace(/^\$\$+|\$\$+$/g, '').replace(/^\$+|\$+$/g, '').trim();

  // Sửa lỗi rac / \f và \b bị mất backslash do escape chuỗi
  s = s.replace(/[\x0C\f]rac/g, '\\frac');
  s = s.replace(/[\x0C\f]/g, '');
  s = s.replace(/\x08acksim\b/g, '\\backsim')
       .replace(/\x08eta\b/g, '\\beta')
       .replace(/\x08egin\{/g, '\\begin{')
       .replace(/\x08ar\{/g, '\\bar{')
       .replace(/\x08ot\b/g, '\\bot')
       .replace(/\x08/g, '');
  s = s.replace(/(?<!\\f|\\|f)rac\{/g, '\\frac{');
  s = s.replace(/(?<![a-zA-Z\\])rac(-?\d+)/g, (_m, digits: string) => {
    const isNeg = digits.startsWith('-');
    const d = isNeg ? digits.slice(1) : digits;
    const prefix = isNeg ? '-' : '';
    if (d.length === 2) return `\\frac{${prefix}${d[0]}}{${d[1]}}`;
    if (d.length === 3) return `\\frac{${prefix}${d[0]}}{${d.slice(1)}}`;
    if (d.length === 4) return `\\frac{${prefix}${d.slice(0, 2)}}{${d.slice(2)}}`;
    return _m;
  });

  // Chuẩn hóa \dfrac, \tfrac, \cfrac -> \frac
  s = s.replace(/\\(?:d|t|c)frac\b/g, '\\frac');

  // Chuẩn hóa \frac không ngoặc như \frac12 -> \frac{1}{2}
  s = s.replace(/\\frac\s*([0-9a-zA-Z])\s*([0-9a-zA-Z])/g, '\\frac{$1}{$2}');
  s = s.replace(/\\frac\s*\{([^}]+)\}\s*([0-9a-zA-Z])/g, '\\frac{$1}{$2}');
  s = s.replace(/\\frac\s*([0-9a-zA-Z])\s*\{([^}]+)\}/g, '\\frac{$1}{$2}');

  // Bảo toàn \{ và \} không thuộc \left\{ / \right\} bằng placeholder để không làm hỏng đếm ngoặc nhọn
  s = s.replace(/\\left\s*\\\{/g, '\\left' + LITERAL_LBRACE);
  s = s.replace(/\\right\s*\\\}/g, '\\right' + LITERAL_RBRACE);
  s = s.replace(/\\\{/g, LITERAL_LBRACE);
  s = s.replace(/\\\}/g, LITERAL_RBRACE);

  // Độ: ^\circ hoặc ^{\circ} -> °
  s = s.replace(/\^\s*\{\s*\\circ\s*\}/g, '°');
  s = s.replace(/\^\s*\\circ\b/g, '°');
  s = s.replace(/\\circ\b/g, '°');
  s = s.replace(/\\degree\b/g, '°');

  // Tập hợp số \mathbb{...}
  s = s.replace(/\\mathbb\s*\{\s*R\s*\}/g, 'ℝ')
       .replace(/\\mathbb\s*\{\s*N\s*\}/g, 'ℕ')
       .replace(/\\mathbb\s*\{\s*Z\s*\}/g, 'ℤ')
       .replace(/\\mathbb\s*\{\s*Q\s*\}/g, 'ℚ')
       .replace(/\\mathbb\s*\{\s*C\s*\}/g, 'ℂ');

  // Gỡ bỏ các lệnh định dạng chữ nhưng giữ nội dung (\mathrm, \mathbf, \mathit, \textbf, ...)
  s = s.replace(/\\(?:mathrm|mathbf|mathit|textbf|boldsymbol|textrm|textit|operatorname|mbox|bm)\s*\{([^{}]*)\}/g, '$1');
  s = s.replace(/\\(?:big|Big|bigg|Bigg|limits|nolimits)\b/g, '');

  // Ký hiệu toán học (\not + toán tử trước, sau đó từng ký hiệu chuẩn Cambria Math)
  s = s.replace(/\\not\s*=/g, ' ≠ ')
       .replace(/\\not\s*\\in\b/g, ' ∉ ')
       .replace(/\\not\s*\\parallel\b/g, ' ∦ ')
       .replace(/\\not\s*\\subseteq\b/g, ' ⊈ ')
       .replace(/\\not\s*\\subset\b/g, ' ⊄ ')
       .replace(/\\not\s*\\equiv\b/g, ' ≢ ')
       .replace(/\\not\s*\\sim\b/g, ' ≁ ')
       .replace(/\\cdot\b/g, ' · ')
       .replace(/\\times\b/g, ' × ')
       .replace(/\\div\b/g, ' ÷ ')
       .replace(/\\pm\b/g, ' ± ')
       .replace(/\\mp\b/g, ' ∓ ')
       .replace(/\\leqslant\b|\\leq?\b/g, ' ≤ ')
       .replace(/\\geqslant\b|\\geq?\b/g, ' ≥ ')
       .replace(/\\neq?\b/g, ' ≠ ')
       .replace(/\\nless\b/g, ' ≮ ')
       .replace(/\\ngtr\b/g, ' ≯ ')
       .replace(/\\ll\b/g, ' ≪ ')
       .replace(/\\gg\b/g, ' ≫ ')
       .replace(/\\approx\b/g, ' ≈ ')
       .replace(/\\equiv\b/g, ' ≡ ')
       .replace(/\\backsimeq\b/g, ' ⋍ ')
       .replace(/(?:\\)?backsim\b/g, ' ∽ ')
       .replace(/\\simeq\b/g, ' ≃ ')
       .replace(/\\nsim\b/g, ' ≁ ')
       .replace(/\\sim\b/g, ' ∽ ')
       .replace(/\\ncong\b/g, ' ≇ ')
       .replace(/\\cong\b/g, ' ≅ ')
       .replace(/\\propto\b/g, ' ∝ ')
       .replace(/\\implies\b|\\Longrightarrow\b|\\Rightarrow\b/g, ' ⇒ ')
       .replace(/\\impliedby\b|\\Longleftarrow\b|\\Leftarrow\b/g, ' ⇐ ')
       .replace(/\\iff\b|\\Longleftrightarrow\b|\\Leftrightarrow\b/g, ' ⇔ ')
       .replace(/\\longrightarrow\b|\\to\b|\\rightarrow\b/g, ' → ')
       .replace(/\\longleftarrow\b|\\leftarrow\b/g, ' ← ')
       .replace(/\\longleftrightarrow\b|\\leftrightarrow\b/g, ' ↔ ')
       .replace(/\\rightleftharpoons\b/g, ' ⇌ ')
       .replace(/\\uparrow\b/g, ' ↑ ')
       .replace(/\\downarrow\b/g, ' ↓ ')
       .replace(/\\mapsto\b/g, ' ↦ ')
       .replace(/\\perp\b|\\bot\b/g, ' ⊥ ')
       .replace(/\\nparallel\b/g, ' ∦ ')
       .replace(/\\parallel\b/g, ' ∥ ')
       .replace(/\\in\b/g, ' ∈ ')
       .replace(/\\notin\b/g, ' ∉ ')
       .replace(/\\nsubseteq\b/g, ' ⊈ ')
       .replace(/\\nsubset\b/g, ' ⊄ ')
       .replace(/\\subseteq\b/g, ' ⊆ ')
       .replace(/\\subset\b/g, ' ⊂ ')
       .replace(/\\supseteq\b/g, ' ⊇ ')
       .replace(/\\supset\b/g, ' ⊃ ')
       .replace(/\\setminus\b/g, ' ∖ ')
       .replace(/\\cup\b/g, ' ∪ ')
       .replace(/\\cap\b/g, ' ∩ ')
       .replace(/\\emptyset\b|\\varnothing\b/g, ' ∅ ')
       .replace(/\\forall\b/g, ' ∀ ')
       .replace(/\\nexists\b/g, ' ∄ ')
       .replace(/\\exists\b/g, ' ∃ ')
       .replace(/\\therefore\b/g, ' ∴ ')
       .replace(/\\because\b/g, ' ∵ ')
       .replace(/\\land\b|\\wedge\b/g, ' ∧ ')
       .replace(/\\lor\b|\\vee\b/g, ' ∨ ')
       .replace(/\\lnot\b|\\neg\b/g, ' ¬ ')
       .replace(/\\infty\b/g, ' ∞ ')
       .replace(/\\ldots\b|\\dots\b/g, '…')
       .replace(/\\cdots\b/g, '⋯')
       .replace(/\\vdots\b/g, '⋮')
       .replace(/\\ddots\b/g, '⋱')
       .replace(/\\star\b/g, ' ⋆ ')
       .replace(/\\ast\b/g, ' ∗ ')
       .replace(/\\bullet\b/g, ' • ')
       .replace(/\\oplus\b/g, ' ⊕ ')
       .replace(/\\otimes\b/g, ' ⊗ ')
       .replace(/\\nmid\b/g, ' ∤ ')
       .replace(/\\mid\b/g, ' ∣ ')
       .replace(/\\prime\b/g, '′')
       .replace(/\\pi\b/g, 'π')
       .replace(/\\alpha\b/g, 'α')
       .replace(/\\beta\b/g, 'β')
       .replace(/\\gamma\b/g, 'γ')
       .replace(/\\delta\b/g, 'δ')
       .replace(/\\Delta\b|\\varDelta\b/g, 'Δ')
       .replace(/\\varepsilon\b|\\epsilon\b/g, 'ε')
       .replace(/\\zeta\b/g, 'ζ')
       .replace(/\\eta\b/g, 'η')
       .replace(/\\vartheta\b|\\theta\b/g, 'θ')
       .replace(/\\iota\b/g, 'ι')
       .replace(/\\kappa\b/g, 'κ')
       .replace(/\\lambda\b/g, 'λ')
       .replace(/\\mu\b/g, 'μ')
       .replace(/\\nu\b/g, 'ν')
       .replace(/\\xi\b/g, 'ξ')
       .replace(/\\rho\b|\\varrho\b/g, 'ρ')
       .replace(/\\sigma\b|\\varsigma\b/g, 'σ')
       .replace(/\\tau\b/g, 'τ')
       .replace(/\\upsilon\b/g, 'υ')
       .replace(/\\varphi\b|\\phi\b/g, 'φ')
       .replace(/\\chi\b/g, 'χ')
       .replace(/\\psi\b/g, 'ψ')
       .replace(/\\omega\b/g, 'ω')
       .replace(/\\Gamma\b/g, 'Γ')
       .replace(/\\Theta\b/g, 'Θ')
       .replace(/\\Lambda\b/g, 'Λ')
       .replace(/\\Xi\b/g, 'Ξ')
       .replace(/\\Pi\b/g, 'Π')
       .replace(/\\Sigma\b/g, 'Σ')
       .replace(/\\Phi\b/g, 'Φ')
       .replace(/\\Psi\b/g, 'Ψ')
       .replace(/\\Omega\b/g, 'Ω')
       .replace(/\\measuredangle\b/g, '∡')
       .replace(/\\angle\b|\\sphericalangle\b/g, '∠')
       .replace(/\\triangle\b/g, '△')
       .replace(/\\triangleleft\b/g, '◁')
       .replace(/\\triangleright\b/g, '▷')
       .replace(/\\square\b|\\Box\b/g, '□')
       .replace(/\\%/g, '%')
       .replace(/\\quad|\\qquad|\\;|\\,|\\:|\\!|\\ /g, ' ');

  return s;
}

function findMatchingLeftRight(str: string, startAfterLeft: number): { inner: string; rightEndIdx: number; endDelim: string } | null {
  let depth = 1;
  let k = startAfterLeft;
  while (k < str.length) {
    if (str.startsWith('\\left', k)) {
      depth++;
      k += 5;
      continue;
    }
    if (str.startsWith('\\right', k)) {
      depth--;
      if (depth === 0) {
        const inner = str.slice(startAfterLeft, k);
        let afterRight = k + 6;
        while (afterRight < str.length && str[afterRight] === ' ') afterRight++;
        let endDelim = '';
        if (str.startsWith('\\rangle', afterRight)) {
          endDelim = '⟩';
          afterRight += 7;
        } else if (afterRight < str.length) {
          const ch = str[afterRight];
          if (ch === LITERAL_RBRACE) endDelim = '}';
          else if (ch === '.') endDelim = '';
          else endDelim = ch;
          afterRight++;
        }
        return { inner, rightEndIdx: afterRight, endDelim };
      }
      k += 6;
      continue;
    }
    k++;
  }
  return null;
}

/**
 * Chuyển đổi mã LaTeX thành phần tử docx.Math (OMML) chuẩn hiển thị trực quan trong Microsoft Word
 */
export function parseLatexToDocxMath(
  latexStr: string,
  options?: { size?: number; color?: string }
): DocxMath | null {
  if (!latexStr || typeof latexStr !== 'string') return null;

  try {
    const s = cleanLatexSymbols(latexStr);
    if (!s.trim()) return null;

    const fontSize = options?.size || 28;
    const color = options?.color;

    const makeRun = (txt: string, plainText = false) => {
      const restored = txt
        .replaceAll(LITERAL_LBRACE, '{')
        .replaceAll(LITERAL_RBRACE, '}');
      return new StyledMathRun(restored, fontSize, color, plainText);
    };

    const readScriptArg = (str: string, pos: number): { content: string; nextIdx: number } => {
      let k = pos;
      while (k < str.length && str[k] === ' ') k++;
      if (k >= str.length) return { content: '', nextIdx: k };
      if (str[k] === '{') {
        const close = findMatchingBrace(str, k);
        if (close !== -1) {
          return { content: str.substring(k + 1, close), nextIdx: close + 1 };
        }
      }
      // Xử lý lệnh LaTeX đơn làm chỉ số (vd x^\alpha)
      if (str[k] === '\\') {
        const cmdMatch = str.slice(k).match(/^\\[a-zA-Z]+/);
        if (cmdMatch) {
          return { content: cmdMatch[0], nextIdx: k + cmdMatch[0].length };
        }
      }
      return { content: str[k] || '', nextIdx: k + 1 };
    };

    const popBaseToken = (tokens: any[]): any => {
      const last = tokens.pop();
      if (!last) return makeRun('');
      if (last instanceof StyledMathRun && !last.plainText && last.rawText.length > 1) {
        const t = last.rawText;
        // Giữ nguyên số nhiều chữ số làm cơ số (vd 10^3 -> 10 là cơ số)
        if (/^\d+$/.test(t)) return last;
        // Nếu kết thúc bằng chữ cái hoặc số đơn lẻ dính tiền tố (vd "2x" trong "2x^2"), tách phần cuối làm cơ số
        const prefix = t.slice(0, -1);
        const baseChar = t.slice(-1);
        if (prefix && !/\s$/.test(prefix)) {
          tokens.push(makeRun(prefix));
          return makeRun(baseChar);
        }
      }
      return last;
    };

    function parseSegment(str: string): any[] {
      const tokens: any[] = [];
      let i = 0;

      while (i < str.length) {
        // 1. Hệ phương trình: \begin{cases} ... \end{cases}
        if (str.startsWith('\\begin{cases}', i)) {
          const endTag = '\\end{cases}';
          const endIdx = str.indexOf(endTag, i + 13);
          if (endIdx !== -1) {
            const body = str.slice(i + 13, endIdx);
            const rawRows = body.split(/\\\\/).map(r => r.trim()).filter(Boolean);
            const parsedRows = rawRows.length > 0
              ? rawRows.map(r => parseSegment(r))
              : [[makeRun('')]];
            tokens.push(new MathDelimited('{', '', [new MathEqArray(parsedRows)]));
            i = endIdx + endTag.length;
            continue;
          }
        }

        // 2. Ngoặc co giãn: \left ... \right
        if (str.startsWith('\\left', i)) {
          let p = i + 5;
          while (p < str.length && str[p] === ' ') p++;
          let begDelim = '(';
          if (str.startsWith('\\langle', p)) {
            begDelim = '⟨';
            p += 7;
          } else if (p < str.length) {
            const ch = str[p];
            if (ch === LITERAL_LBRACE) begDelim = '{';
            else if (ch === '.') begDelim = '';
            else begDelim = ch;
            p++;
          }
          const matched = findMatchingLeftRight(str, p);
          if (matched) {
            tokens.push(new MathDelimited(begDelim, matched.endDelim, parseSegment(matched.inner.trim())));
            i = matched.rightEndIdx;
            continue;
          }
        }

        // 3. Phân số: \frac{num}{den}
        if (str.startsWith('\\frac{', i)) {
          const open1 = i + 5;
          const close1 = findMatchingBrace(str, open1);
          if (close1 !== -1) {
            let open2 = close1 + 1;
            while (open2 < str.length && str[open2] === ' ') open2++;
            if (str[open2] === '{') {
              const close2 = findMatchingBrace(str, open2);
              if (close2 !== -1) {
                const numText = str.substring(open1 + 1, close1).trim();
                const denText = str.substring(open2 + 1, close2).trim();
                tokens.push(new MathFraction({
                  numerator: parseSegment(numText),
                  denominator: parseSegment(denText)
                }));
                i = close2 + 1;
                continue;
              }
            }
          }
        }

        // 4. Căn thức: \sqrt[deg]{rad} hoặc \sqrt{rad}
        if (str.startsWith('\\sqrt[', i)) {
          const closeBracket = findMatchingBracket(str, i + 5);
          if (closeBracket !== -1) {
            let openBrace = closeBracket + 1;
            while (openBrace < str.length && str[openBrace] === ' ') openBrace++;
            if (str[openBrace] === '{') {
              const closeBrace = findMatchingBrace(str, openBrace);
              if (closeBrace !== -1) {
                const degText = str.substring(i + 6, closeBracket).trim();
                const radText = str.substring(openBrace + 1, closeBrace).trim();
                tokens.push(new MathRadical({
                  degree: parseSegment(degText),
                  children: parseSegment(radText)
                }));
                i = closeBrace + 1;
                continue;
              }
            }
          }
        }
        if (str.startsWith('\\sqrt{', i)) {
          const open = i + 5;
          const close = findMatchingBrace(str, open);
          if (close !== -1) {
            const radText = str.substring(open + 1, close).trim();
            tokens.push(new MathRadical({
              children: parseSegment(radText)
            }));
            i = close + 1;
            continue;
          }
        }

        // 5. Góc & dấu trên đầu: \widehat{...}, \hat{...}, \overrightarrow{...}, \vec{...}, \overline{...}, \bar{...}
        const accentSpecs: { prefix: string; type: 'hat' | 'vec' | 'bar' }[] = [
          { prefix: '\\widehat{', type: 'hat' },
          { prefix: '\\hat{', type: 'hat' },
          { prefix: '\\overrightarrow{', type: 'vec' },
          { prefix: '\\vec{', type: 'vec' },
          { prefix: '\\overline{', type: 'bar' },
          { prefix: '\\bar{', type: 'bar' }
        ];
        let matchedAccent = false;
        for (const spec of accentSpecs) {
          if (str.startsWith(spec.prefix, i)) {
            const open = i + spec.prefix.length - 1;
            const close = findMatchingBrace(str, open);
            if (close !== -1) {
              const inner = str.substring(open + 1, close).trim();
              const children = parseSegment(inner);
              if (spec.type === 'hat') {
                tokens.push(new MathAccent('\u0302', children));
              } else if (spec.type === 'vec') {
                tokens.push(new MathAccent('\u20D7', children));
              } else {
                tokens.push(new MathOverBar(children));
              }
              i = close + 1;
              matchedAccent = true;
              break;
            }
          }
        }
        if (matchedAccent) continue;

        // 6. Chữ thường trong toán: \text{...}
        if (str.startsWith('\\text{', i)) {
          const open = i + 5;
          const close = findMatchingBrace(str, open);
          if (close !== -1) {
            const txt = str.substring(open + 1, close);
            tokens.push(makeRun(txt, true));
            i = close + 1;
            continue;
          }
        }

        // 7. Tổng \sum và Tích phân \int kèm cận dưới/trên
        if (str.startsWith('\\sum', i) || str.startsWith('\\int', i)) {
          const isSum = str.startsWith('\\sum', i);
          let k = i + 4;
          let sub: string | undefined;
          let sup: string | undefined;
          for (let pass = 0; pass < 2; pass++) {
            while (k < str.length && str[k] === ' ') k++;
            if (str[k] === '_' && sub === undefined) {
              const r = readScriptArg(str, k + 1);
              sub = r.content;
              k = r.nextIdx;
            } else if (str[k] === '^' && sup === undefined) {
              const r = readScriptArg(str, k + 1);
              sup = r.content;
              k = r.nextIdx;
            }
          }
          const rest = str.slice(k).trim();
          const NaryClass = isSum ? MathSum : MathIntegral;
          tokens.push(new NaryClass({
            children: rest ? parseSegment(rest) : [makeRun('')],
            ...(sub !== undefined ? { subScript: parseSegment(sub) } : {}),
            ...(sup !== undefined ? { superScript: parseSegment(sup) } : {})
          }));
          i = str.length;
          continue;
        }

        // 8. Số mũ ^ và chỉ số dưới _ (hỗ trợ cả kết hợp x_0^2 hoặc x^2_0)
        if (str[i] === '^' || str[i] === '_') {
          let subText: string | undefined;
          let supText: string | undefined;
          let k = i;

          if (str[k] === '^') {
            const r1 = readScriptArg(str, k + 1);
            supText = r1.content;
            k = r1.nextIdx;
            if (k < str.length && str[k] === '_') {
              const r2 = readScriptArg(str, k + 1);
              subText = r2.content;
              k = r2.nextIdx;
            }
          } else {
            const r1 = readScriptArg(str, k + 1);
            subText = r1.content;
            k = r1.nextIdx;
            if (k < str.length && str[k] === '^') {
              const r2 = readScriptArg(str, k + 1);
              supText = r2.content;
              k = r2.nextIdx;
            }
          }

          const baseToken = popBaseToken(tokens);
          if (subText !== undefined && supText !== undefined) {
            tokens.push(new MathSubSuperScript({
              children: [baseToken],
              subScript: parseSegment(subText),
              superScript: parseSegment(supText)
            }));
          } else if (supText !== undefined) {
            tokens.push(new MathSuperScript({
              children: [baseToken],
              superScript: parseSegment(supText)
            }));
          } else if (subText !== undefined) {
            tokens.push(new MathSubScript({
              children: [baseToken],
              subScript: parseSegment(subText)
            }));
          }
          i = k;
          continue;
        }

        // 9. Ngoặc nhọn nhóm {...} (không phải literal \{ \})
        if (str[i] === '{') {
          const close = findMatchingBrace(str, i);
          if (close !== -1) {
            const inner = str.substring(i + 1, close);
            tokens.push(...parseSegment(inner));
            i = close + 1;
            continue;
          }
          tokens.push(makeRun('{'));
          i++;
          continue;
        }

        // 10. Lệnh LaTeX còn lại (vd \sin, \cos, \tan, \log, \ln, \lim) hoặc lệnh lỗi ngoặc -> bỏ dấu \
        if (str[i] === '\\') {
          const cmdMatch = str.slice(i).match(/^\\([a-zA-Z]+)/);
          if (cmdMatch) {
            tokens.push(makeRun(cmdMatch[1], true));
            i += cmdMatch[0].length;
            continue;
          }
          // Backslash đơn lẻ không rõ nghĩa -> bỏ qua
          i++;
          continue;
        }

        // 11. Đoạn văn bản / toán tử thông thường
        let plain = '';
        while (
          i < str.length &&
          str[i] !== '^' &&
          str[i] !== '_' &&
          str[i] !== '{' &&
          str[i] !== '\\'
        ) {
          plain += str[i];
          i++;
        }
        if (plain) {
          tokens.push(makeRun(plain));
        }
      }

      return tokens.length > 0 ? tokens : [makeRun('')];
    }

    const elements = parseSegment(s);
    return new DocxMath({ children: elements });
  } catch (err) {
    console.warn('OMML parse fallback:', latexStr, err);
    return null;
  }
}
