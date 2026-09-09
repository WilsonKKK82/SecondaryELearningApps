const SUPERSCRIPT_MAP = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  a: 'ᵃ',
  b: 'ᵇ',
  c: 'ᶜ',
  m: 'ᵐ',
  n: 'ⁿ',
  x: 'ˣ',
  y: 'ʸ',
  i: 'ⁱ',
};

const SUBSCRIPT_MAP = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  a: 'ₐ',
  e: 'ₑ',
  h: 'ₕ',
  i: 'ᵢ',
  j: 'ⱼ',
  k: 'ₖ',
  l: 'ₗ',
  m: 'ₘ',
  n: 'ₙ',
  o: 'ₒ',
  p: 'ₚ',
  r: 'ᵣ',
  s: 'ₛ',
  t: 'ₜ',
  u: 'ᵤ',
  v: 'ᵥ',
  x: 'ₓ',
};

const LATEX_REPLACEMENTS = [
  ['\\times', '×'],
  ['\\cdot', '·'],
  ['\\cdots', '⋯'],
  ['\\ldots', '…'],
  ['\\dots', '…'],
  ['\\div', '÷'],
  ['\\pm', '±'],
  ['\\theta', 'θ'],
  ['\\alpha', 'α'],
  ['\\beta', 'β'],
  ['\\gamma', 'γ'],
  ['\\pi', 'π'],
  ['\\leq', '≤'],
  ['\\geq', '≥'],
  ['\\neq', '≠'],
  ['\\ne', '≠'],
  ['\\approx', '≈'],
  ['\\infty', '∞'],
  ['\\in', '∈'],
  ['\\notin', '∉'],
  ['\\subseteq', '⊆'],
  ['\\subset', '⊂'],
  ['\\parallel', '∥'],
  ['\\perp', '⊥'],
  ['\\angle', '∠'],
  ['\\rightarrow', '→'],
  ['\\to', '→'],
];

function mapToken(token, map) {
  let source = String(token || '').trim();
  if (!source) return '';

  if (map === SUPERSCRIPT_MAP && source.startsWith('(') && source.endsWith(')')) {
    source = source.slice(1, -1).trim();
  }

  let rendered = '';
  for (const char of source) {
    rendered += map[char] || char;
  }
  return rendered;
}

function replaceLatexSymbols(line) {
  let output = line;
  for (const [needle, replacement] of LATEX_REPLACEMENTS) {
    output = output.split(needle).join(replacement);
  }
  output = output.replace(/\btheta\b/gi, 'θ');
  output = output.replace(/\bpi\b/gi, 'π');
  output = output.replace(/\bsqrt\b/gi, '√');
  output = output.replace(/\bdegrees?\b/gi, '°');
  return output;
}

function toMathematicalBold(value) {
  return [...String(value || '')].map((character) => {
    const codePoint = character.codePointAt(0);
    if (codePoint >= 0x41 && codePoint <= 0x5a) {
      return String.fromCodePoint(0x1d400 + codePoint - 0x41);
    }
    if (codePoint >= 0x61 && codePoint <= 0x7a) {
      return String.fromCodePoint(0x1d41a + codePoint - 0x61);
    }
    if (codePoint >= 0x30 && codePoint <= 0x39) {
      return String.fromCodePoint(0x1d7ce + codePoint - 0x30);
    }
    return character;
  }).join('');
}

function renderMatrix(environment, rawContent) {
  const rows = String(rawContent || '')
    .split(/\\\\|\\cr/g)
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => row
      .split(/\s*&\s*/)
      .map((cell) => renderMathLine(cell.trim()))
      .join('  '));

  if (!rows.length) return '';

  const bracketSets = {
    pmatrix: ['⎛', '⎜', '⎝', '⎞', '⎟', '⎠'],
    matrix: ['⎛', '⎜', '⎝', '⎞', '⎟', '⎠'],
    smallmatrix: ['(', '│', '(', ')', '│', ')'],
    bmatrix: ['⎡', '⎢', '⎣', '⎤', '⎥', '⎦'],
    Bmatrix: ['⎧', '⎨', '⎩', '⎫', '⎬', '⎭'],
    vmatrix: ['⎪', '⎪', '⎪', '⎪', '⎪', '⎪'],
    Vmatrix: ['‖', '‖', '‖', '‖', '‖', '‖'],
  };
  const [topLeft, middleLeft, bottomLeft, topRight, middleRight, bottomRight] =
    bracketSets[environment] || bracketSets.pmatrix;

  return rows.map((row, index) => {
    const left = rows.length === 1
      ? topLeft
      : index === 0
        ? topLeft
        : index === rows.length - 1
          ? bottomLeft
          : middleLeft;
    const right = rows.length === 1
      ? topRight
      : index === 0
        ? topRight
        : index === rows.length - 1
          ? bottomRight
          : middleRight;
    return left + ' ' + row + ' ' + right;
  }).join('\n');
}

function replaceMatrixEnvironments(line) {
  return line.replace(
    /\\begin\{(pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|matrix|smallmatrix)\}([\s\S]*?)\\end\{\1\}/g,
    (_match, environment, content) => renderMatrix(environment, content),
  );
}

function normalizeLatexFragments(line) {
  let output = line;

  const normalizeTextLike = (value) => {
    const normalized = String(value || '').replace(/\s+/g, ' ').trim();
    return normalized;
  };

  output = output.replace(/([A-Za-z0-9\)])\\operatorname\s*\{([^{}]+)\}/g, (_match, left, inner) => `${left} ${normalizeTextLike(inner)}`);
  output = output.replace(/\\operatorname\s*\{([^{}]+)\}/g, (_match, inner) => normalizeTextLike(inner));

  output = output.replace(/\\(?:mathbf|boldsymbol|bm)\s*\{([^{}]+)\}/g, (_match, inner) => toMathematicalBold(inner));
  output = output.replace(/\\(?:mathbf|boldsymbol|bm)\s*([A-Za-z0-9])/g, (_match, inner) => toMathematicalBold(inner));
  output = output.replace(/\\(?:mathit|mathsf|mathtt|mathbb|mathcal|textbf)\s*\{([^{}]+)\}/g, (_match, inner) => normalizeTextLike(inner));
  output = output.replace(/\\vec\s*\{([^{}]+)\}/g, (_match, inner) => normalizeTextLike(inner) + '⃗');
  output = output.replace(/\\(?:overline|bar)\s*\{([^{}]+)\}/g, (_match, inner) => normalizeTextLike(inner) + '̄');
  output = output.replace(/\\underline\s*\{([^{}]+)\}/g, (_match, inner) => normalizeTextLike(inner) + '̲');
  output = output.replace(/([A-Za-z0-9\)])\\mathrm\s*\{([^{}]+)\}/g, (_match, left, inner) => `${left} ${normalizeTextLike(inner)}`);
  output = output.replace(/\\mathrm\s*\{([^{}]+)\}/g, (_match, inner) => normalizeTextLike(inner));

  output = output.replace(/([A-Za-z0-9\)])\\text\s*\{([^{}]+)\}/g, (_match, left, inner) => `${left} ${normalizeTextLike(inner)}`);
  output = output.replace(/\\text\s*\{([^{}]+)\}/g, (_match, inner) => normalizeTextLike(inner));

  output = output.replace(/\\circ/g, '°');
  output = output.replace(/([0-9]+)\s*\^\s*°/g, '$1°');
  output = output.replace(/([A-Za-z0-9\)])\s*\^\s*\{\s*°\s*\}/g, '$1°');
  output = output.replace(/([A-Za-z0-9\)])\s*\^\s*°/g, '$1°');

  output = output.replace(/\\(?:quad|qquad|,|;|:|!)/g, ' ');
  output = output.replace(/\\(?:displaystyle|textstyle|scriptstyle|limits)/g, '');
  output = output.replace(/\\([{}%_])/g, '$1');
  output = output.replace(/\\\s+/g, ' ');

  return output;
}

function normalizeMagnitudeNotation(value) {
  let output = String(value || '');

  // Normalize LaTeX absolute-value delimiters before unsupported-command
  // cleanup so they never disappear from the rendered answer.
  output = output.replace(/\\(?:left|right)\s*/g, '');
  output = output.replace(/\\(?:lvert|rvert)\b/g, '|');

  // Keep absolute-value bars compact and readable on small screens.
  output = output.replace(/\|\s*([^|\n]+?)\s*\|/g, (_match, inner) => {
    return `|${String(inner).trim()}|`;
  });

  // Some models use slash delimiters for magnitude, for example /y/.
  // Treat only a simple variable/token pair as magnitude so normal fractions
  // and division expressions remain unchanged.
  output = output.replace(
    /(^|[\s([{])\/\s*([A-Za-z](?:\s*[_^]?\s*[A-Za-z0-9]+)?)\s*\/(?=$|[\s)\]},.;:!?])/g,
    (_match, prefix, inner) => `${prefix}|${String(inner).replace(/\s+/g, '')}|`,
  );

  return output;
}

function normalizeEquationSpacing(line) {
  return line
    .split('\n')
    .map((part) => part
      .replace(/\s*=\s*/g, ' = ')
      .replace(/\s*\+\s*/g, ' + ')
      .replace(/\s*\/\s*/g, ' / ')
      .replace(/\b([A-Za-z]+)-([A-Za-z]+)\b/g, '$1-$2')
      .replace(/\s+/g, ' ')
      .trim())
    .join('\n');
}

function renderMathLine(rawLine) {
  let line = String(rawLine || '');
  if (!line) return '';

  line = line.replace(/\$\$/g, '').replace(/\$/g, '');
  line = line.replace(/\\[\[\]\(\)]/g, '');
  line = normalizeMagnitudeNotation(line);
  line = replaceMatrixEnvironments(line);
  line = line.replace(/\\begin\{(?:aligned|align|align\*)\}/g, '').replace(/\\end\{(?:aligned|align|align\*)\}/g, '');
  line = replaceLatexSymbols(line);
  line = normalizeLatexFragments(line);

  const fractionPattern = /\\frac\{([^{}]+)\}\{([^{}]+)\}/g;
  for (let i = 0; i < 4; i += 1) {
    const next = line.replace(fractionPattern, (_match, numerator, denominator) => {
      return `(${renderMathLine(numerator)}) / (${renderMathLine(denominator)})`;
    });
    if (next === line) break;
    line = next;
  }

  const rootPattern = /\\sqrt\{([^{}]+)\}/g;
  for (let i = 0; i < 4; i += 1) {
    const next = line.replace(rootPattern, (_match, inner) => {
      return `√(${renderMathLine(inner)})`;
    });
    if (next === line) break;
    line = next;
  }
  line = line.replace(/\\sqrt/g, '√');
  line = line.replace(/\\\\/g, '\n');

  line = line.replace(/([A-Za-z0-9)\]])\s*\^\s*\{([^{}]+)\}/g, (_match, base, exponent) => {
    return `${base}${mapToken(exponent, SUPERSCRIPT_MAP)}`;
  });

  line = line.replace(/([A-Za-z0-9)\]])\s*\^\s*\(([^()]*)\)/g, (_match, base, exponent) => {
    return `${base}${mapToken(exponent, SUPERSCRIPT_MAP)}`;
  });

  line = line.replace(/([A-Za-z0-9)\]])\s*\^\s*([A-Za-z0-9+\-=]+)/g, (_match, base, exponent) => {
    return `${base}${mapToken(exponent, SUPERSCRIPT_MAP)}`;
  });

  line = line.replace(/([A-Za-z0-9)\]])\s*_\s*\{([^{}]+)\}/g, (_match, base, subscript) => {
    return `${base}${mapToken(subscript, SUBSCRIPT_MAP)}`;
  });

  line = line.replace(/([A-Za-z0-9)\]])\s*_\s*([A-Za-z0-9+\-=()]+)/g, (_match, base, subscript) => {
    return `${base}${mapToken(subscript, SUBSCRIPT_MAP)}`;
  });

  // Keep an unexpected model macro from leaking into the mobile UI.
  line = line.replace(/\\(?:begin|end)\s*\{[^{}]*\}/g, '');
  line = line.replace(/\\[A-Za-z]+/g, '');
  line = line.replace(/[{}]/g, '');

  if (/[=^_√÷×\/]|\d\s*[A-Za-z]|[A-Za-z]\s*\d/.test(line)) {
    line = normalizeEquationSpacing(line);
  }

  return line;
}

export function formatMathText(value) {
  if (value == null) return '';
  const source = String(value);
  return source
    .split('\n')
    .map((line) => renderMathLine(line))
    .join('\n');
}

export function hasMathMarkup(value) {
  const source = String(value || '');
  if (!source) return false;
  return /\\frac|\\sqrt|\\lvert|\\rvert|\\left\||\\right\||\/[^/\n]+\/|\^|_|\$/.test(source);
}
