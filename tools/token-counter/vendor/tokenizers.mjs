// src/utils/data-structures/DictionarySplitter.ts
var WHITESPACE = /\p{White_Space}/u;
var WORD_CHAR = /[\p{Alphabetic}\p{M}\p{Nd}\p{Pc}\p{Join_Control}]/u;
function is_word_char(code_point) {
  return code_point !== void 0 && WORD_CHAR.test(String.fromCodePoint(code_point));
}
function is_single_word(text, start, end) {
  const pair = text.codePointAt(start - 2);
  const before = pair !== void 0 && pair > 65535 ? pair : text.codePointAt(start - 1);
  return !is_word_char(before) && !is_word_char(text.codePointAt(end));
}
var END = Symbol("end");
var DictionarySplitter = class {
  /** Register a spelling and return the token selected for that spelling. */
  add(text, token) {
    if (!text) return;
    this.root ??= /* @__PURE__ */ Object.create(null);
    let node = this.root;
    for (let i = 0; i < text.length; ++i) {
      const ch = text[i];
      node[ch] ??= /* @__PURE__ */ Object.create(null);
      node = node[ch];
    }
    const current = node[END]?.token;
    if (token.normalized && current && current.id < token.id) return current;
    node[END] = { text, token };
    return token;
  }
  /** Return unmatched strings and matches with their spelling and token. */
  split(text) {
    if (!text) return [];
    if (!this.root) return [text];
    const result = [];
    const n = text.length;
    let start = 0;
    let i = 0;
    while (i < n) {
      let node = this.root;
      let match;
      for (let j = i; j < n; ++j) {
        node = node[text[j]];
        if (!node) break;
        match = node[END] ?? match;
      }
      if (!match || match.token.single_word && !is_single_word(text, i, i + match.text.length)) {
        ++i;
        continue;
      }
      let end = i;
      if (match.token.lstrip) {
        while (end > start && WHITESPACE.test(text[end - 1])) --end;
      }
      if (end > start) result.push(text.slice(start, end));
      result.push(match);
      i += match.text.length;
      if (match.token.rstrip) {
        while (i < n && WHITESPACE.test(text[i])) ++i;
      }
      start = i;
    }
    if (start < n) {
      result.push(text.slice(start));
    }
    return result;
  }
};
var DictionarySplitter_default = DictionarySplitter;

// src/core/AddedToken.ts
var AddedToken = class {
  /**
   * Creates a new instance of AddedToken.
   * @param config Added token configuration object.
   */
  constructor(config) {
    this.content = config.content;
    this.id = config.id;
    this.single_word = config.single_word ?? false;
    this.lstrip = config.lstrip ?? false;
    this.rstrip = config.rstrip ?? false;
    this.special = config.special ?? false;
    this.normalized = config.normalized ?? !this.special;
  }
};
var AddedToken_default = AddedToken;

// src/utils/core.ts
var compile_unicode_regexp = (source, flags) => {
  try {
    return new RegExp(source, flags);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    const property_names = /* @__PURE__ */ new Map();
    const rewritten = source.replace(
      /(\\[pP])\{([^}=]+)\}/g,
      (text, p, n, offset) => {
        let preceding_backslashes = 0;
        for (let i = offset - 1; i >= 0 && source[i] === "\\"; --i) {
          ++preceding_backslashes;
        }
        if (preceding_backslashes % 2 === 1) return text;
        let property_name = property_names.get(n);
        if (property_name === void 0) {
          try {
            new RegExp(`\\p{${n}}`, "u");
            property_name = n;
          } catch {
            property_name = `Script=${n}`;
          }
          property_names.set(n, property_name);
        }
        return `${p}{${property_name}}`;
      }
    );
    if (rewritten === source) throw error;
    try {
      return new RegExp(rewritten, flags);
    } catch {
      throw error;
    }
  }
};
var cleanup_rules = [
  [" .", "."],
  [" ?", "?"],
  [" !", "!"],
  [" ,", ","],
  [" ' ", "'"],
  [" n't", "n't"],
  [" 'm", "'m"],
  [" 's", "'s"],
  [" 've", "'ve"],
  [" 're", "'re"]
];
var clean_up_tokenization = (text) => cleanup_rules.reduce(
  (result, [from, to]) => result.replaceAll(from, to),
  text
);
function clean_up_wordpiece(token) {
  if (!token.includes(" ")) return token;
  return clean_up_tokenization(token).replaceAll(" do not", " don't");
}
var create_pattern = (pattern) => {
  if (pattern.Regex !== void 0) {
    const regex = rewrite_oniguruma_to_js(
      normalize_bloom_split_char_class(pattern.Regex)
    );
    return compile_unicode_regexp(regex, "gu");
  } else if (pattern.String !== void 0) {
    return new RegExp(escape_reg_exp(pattern.String), "gu");
  } else {
    console.warn("Unknown pattern type:", pattern);
    return null;
  }
};
var UNICODE_WORD_CHARS_IN_CLASS = "\\p{Alphabetic}\\p{M}\\p{Nd}\\p{Pc}";
var UNICODE_WORD_CHARS = `${UNICODE_WORD_CHARS_IN_CLASS}\\u00B2\\u00B3\\u00B9\\u00BC-\\u00BE`;
var UNICODE_WORD_CLASS = `[${UNICODE_WORD_CHARS}]`;
var UNICODE_NON_WORD_CLASS = `[^${UNICODE_WORD_CHARS}]`;
var UNICODE_WORD_BOUNDARY = `(?:(?<!${UNICODE_WORD_CLASS})(?=${UNICODE_WORD_CLASS})|(?<=${UNICODE_WORD_CLASS})(?!${UNICODE_WORD_CLASS}))`;
var UNICODE_NON_WORD_BOUNDARY = `(?:(?<!${UNICODE_WORD_CLASS})(?!${UNICODE_WORD_CLASS})|(?<=${UNICODE_WORD_CLASS})(?=${UNICODE_WORD_CLASS}))`;
var LINE_START_ANCHOR = "(?:(?<![\\s\\S])|(?<=\\n))";
var LINE_END_ANCHOR = "(?:(?=\\n)|(?![\\s\\S]))";
var HEX_DIGIT_CHARS = "0-9A-Fa-f";
var ESCAPE_REWRITES = /* @__PURE__ */ new Map([
  ["A", "(?<![\\s\\S])"],
  ["z", "(?![\\s\\S])"],
  ["Z", "(?=\\n?(?![\\s\\S]))"],
  // \Z permits a single optional final \n (not \r\n)
  ["h", `[${HEX_DIGIT_CHARS}]`],
  ["H", `[^${HEX_DIGIT_CHARS}]`],
  ["w", UNICODE_WORD_CLASS],
  ["W", UNICODE_NON_WORD_CLASS],
  ["d", "\\p{Nd}"],
  ["D", "\\P{Nd}"],
  ["s", "\\p{White_Space}"],
  // JS \s wrongly adds U+FEFF and misses \x85
  ["S", "\\P{White_Space}"],
  ["b", UNICODE_WORD_BOUNDARY],
  ["B", UNICODE_NON_WORD_BOUNDARY],
  ["a", "\\x07"],
  ["e", "\\x1B"]
]);
var CLASS_ESCAPE_REWRITES = /* @__PURE__ */ new Map([
  ["h", HEX_DIGIT_CHARS],
  ["w", UNICODE_WORD_CHARS_IN_CLASS],
  ["d", "\\p{Nd}"],
  ["D", "\\P{Nd}"],
  ["s", "\\p{White_Space}"],
  ["S", "\\P{White_Space}"],
  ["a", "\\x07"],
  ["e", "\\x1B"]
]);
var CLASS_COMPLEMENT_ALTERNATIVES = /* @__PURE__ */ new Map([
  ["W", `[^${UNICODE_WORD_CHARS_IN_CLASS}]`],
  ["H", `[^${HEX_DIGIT_CHARS}]`]
]);
var RAW_WHITESPACE_ESCAPES = /* @__PURE__ */ new Map([
  ["\n", "\\n"],
  ["\r", "\\r"],
  ["	", "\\t"],
  ["\f", "\\f"],
  ["\v", "\\v"]
]);
var POSIX_CLASS_FRAGMENTS = /* @__PURE__ */ new Map([
  ["alpha", "\\p{Alphabetic}"],
  ["alnum", "\\p{Alphabetic}\\p{Nd}"],
  ["digit", "\\p{Nd}"],
  ["lower", "\\p{Lowercase}"],
  ["upper", "\\p{Uppercase}"],
  ["space", "\\p{White_Space}"],
  ["blank", "\\t\\p{Zs}"],
  ["punct", "\\p{P}\\p{S}"],
  ["cntrl", "\\p{Cc}"],
  ["word", UNICODE_WORD_CHARS_IN_CLASS],
  ["xdigit", HEX_DIGIT_CHARS]
]);
var JS_SYNTAX_CHARS = "^$\\.*+?()[]{}|/";
var GROUP_PREFIX_RE = /^\(\?(?:<[=!]|<[A-Za-z_][A-Za-z0-9_]*>|[:=!>])/;
var BRACED_ESCAPE_RE = /^\\([pPxu])\{([^}]*)\}/;
var QUANTIFIER_BRACE_RE = /^\{(\d+(?:,\d*)?|,\d+)\}/;
var POSIX_BRACKET_RE = /^\[:(\^?)(\p{Alphabetic}+):\]/u;
var EMPTY_NEGATED_POSIX_BRACKET_RE = /^\[:\^:\]/;
var UNSUPPORTED_POSIX_BRACKET_RE = /^\[(?:\.[^\]]*\.\]|=[^\]]*=\])/;
var FIXED_WIDTH_ESCAPE_RE = /^(?:\\x[0-9A-Fa-f]{2}|\\u[0-9A-Fa-f]{4}|\\c[A-Za-z])/;
var is_ascii_letter = (char) => char >= "A" && char <= "Z" || char >= "a" && char <= "z";
var character_at = (text, index) => String.fromCodePoint(text.codePointAt(index));
var get_ascii_folded_hex_atom = (hex) => {
  if (!/^[0-9A-Fa-f]{1,8}$/.test(hex)) return null;
  const code_point = Number.parseInt(hex, 16);
  if (code_point > 127) return null;
  const letter = String.fromCharCode(code_point);
  return is_ascii_letter(letter) ? `[${letter.toLowerCase()}${letter.toUpperCase()}]` : null;
};
var normalize_bloom_split_char_class = (regex) => regex.replace(/\[\^\(\\s\|\[([^\]]+)\]\)\]/g, "[^()|\\s$1]");
var ANY_CODE_POINT = "[\\s\\S]";
var MAX_CHARACTER_CLASS_NESTING_DEPTH = 256;
var create_character_class_operand = () => ({
  fragment: "",
  alternatives: [],
  tail: null,
  contains_complex_set: false
});
var throw_character_class_range_error = (index) => {
  throw new SyntaxError(
    `Unsupported range with a set-valued character-class operand at index ${index}`
  );
};
var add_character_class_atom = (operand, atom, index, contains_complex_set = true) => {
  if (operand.tail === "range") throw_character_class_range_error(index);
  operand.alternatives.push(atom);
  operand.tail = "set";
  operand.contains_complex_set = operand.contains_complex_set || contains_complex_set;
};
var append_character_class_fragment = (operand, fragment, set_valued = false, index = -1) => {
  if (set_valued && operand.tail === "range") {
    throw_character_class_range_error(index);
  }
  if (operand.tail === "range") {
    operand.fragment += fragment;
    operand.tail = "complete_range";
    return;
  }
  operand.fragment += fragment;
  operand.tail = set_valued ? "set" : "scalar";
  operand.contains_complex_set = operand.contains_complex_set || set_valued;
};
var rewrite_character_class_escape = (regex, index, operand) => {
  const braced = BRACED_ESCAPE_RE.exec(regex.slice(index));
  if (braced) {
    const [text, kind, body] = braced;
    if (kind === "P" && body === "Word") {
      add_character_class_atom(
        operand,
        `[^${UNICODE_WORD_CHARS_IN_CLASS}]`,
        index
      );
    } else {
      const replacement2 = kind === "x" ? `\\u{${body}}` : kind === "p" && body === "Word" ? UNICODE_WORD_CHARS_IN_CLASS : text;
      append_character_class_fragment(
        operand,
        replacement2,
        kind === "p" || kind === "P",
        index
      );
    }
    return index + text.length;
  }
  const fixed_width = FIXED_WIDTH_ESCAPE_RE.exec(regex.slice(index));
  if (fixed_width) {
    append_character_class_fragment(operand, fixed_width[0]);
    return index + fixed_width[0].length;
  }
  if (index + 1 >= regex.length) {
    throw new SyntaxError(
      `Unterminated escape in character class at index ${index}`
    );
  }
  const next = character_at(regex, index + 1);
  const next_end = index + 1 + next.length;
  const raw_whitespace = RAW_WHITESPACE_ESCAPES.get(next);
  if (raw_whitespace !== void 0) {
    append_character_class_fragment(operand, raw_whitespace);
    return next_end;
  }
  const complement = CLASS_COMPLEMENT_ALTERNATIVES.get(next);
  if (complement !== void 0) {
    add_character_class_atom(operand, complement, index);
    return next_end;
  }
  const rewrite = CLASS_ESCAPE_REWRITES.get(next);
  let replacement;
  let set_valued = false;
  if (rewrite !== void 0) {
    replacement = rewrite;
    set_valued = next !== "a" && next !== "e";
  } else if (/[A-Za-z0-9]/.test(next)) {
    replacement = `\\${next}`;
  } else if (JS_SYNTAX_CHARS.includes(next) || next === "-") {
    replacement = `\\${next}`;
  } else {
    replacement = next;
  }
  append_character_class_fragment(operand, replacement, set_valued, index);
  return next_end;
};
var compile_character_set_union = (pieces) => {
  if (pieces.length === 1) return pieces[0];
  return `(?:(?=(?:${pieces.join("|")}))${ANY_CODE_POINT})`;
};
var compile_character_class_operand = (operand) => {
  const pieces = operand.fragment.length === 0 ? operand.alternatives : [`[${operand.fragment}]`, ...operand.alternatives];
  return compile_character_set_union(pieces);
};
var get_ascii_fold_additions = (positive_atom) => {
  const membership = compile_unicode_regexp(`^(?:${positive_atom})$`, "u");
  let additions = "";
  for (let offset = 0; offset < 26; ++offset) {
    const upper = String.fromCharCode(65 + offset);
    const lower = String.fromCharCode(97 + offset);
    const has_upper = membership.test(upper);
    const has_lower = membership.test(lower);
    if (has_upper !== has_lower) additions += has_upper ? lower : upper;
  }
  return additions;
};
var parse_character_class = (regex, start, ascii_fold, apply_ascii_fold = true, nesting_depth = 1) => {
  if (nesting_depth > MAX_CHARACTER_CLASS_NESTING_DEPTH) {
    throw new SyntaxError(
      `Maximum character-class nesting depth of ${MAX_CHARACTER_CLASS_NESTING_DEPTH} exceeded at index ${start}`
    );
  }
  let i = start + 1;
  const negated = regex[i] === "^";
  if (negated) ++i;
  const first_content_index = i;
  const operands = [create_character_class_operand()];
  let operand = operands[0];
  let contains_nested_negated_complex_set = false;
  while (i < regex.length) {
    const char = character_at(regex, i);
    if (char === "\\") {
      i = rewrite_character_class_escape(regex, i, operand);
      continue;
    }
    if (char === "]") {
      if (i === first_content_index) {
        append_character_class_fragment(operand, "\\]");
        ++i;
        continue;
      }
      if (operand.tail === null) {
        if (operands.length > 1) {
          throw new SyntaxError(
            `Malformed character-class intersection with an empty operand at index ${i}`
          );
        }
        throw new SyntaxError(`Empty character class at index ${start}`);
      }
      const contains_complex_set = operands.some(
        (candidate) => candidate.contains_complex_set
      );
      if (negated && operands.length > 1 && contains_nested_negated_complex_set) {
        throw new SyntaxError(
          `Unsupported outer-negated character-class intersection with a nested negated class containing a Unicode property, POSIX class, or shorthand at index ${start}`
        );
      }
      const first_atom = compile_character_class_operand(operands[0]);
      let positive_atom = first_atom;
      if (operands.length > 1) {
        let lookaheads = "";
        for (let j = 1; j < operands.length; ++j) {
          lookaheads += `(?=${compile_character_class_operand(operands[j])})`;
        }
        positive_atom = `(?:${lookaheads}${first_atom})`;
      }
      const is_direct_class = operands.length === 1 && operand.alternatives.length === 0;
      let direct_fragment = operand.fragment;
      if (ascii_fold && apply_ascii_fold) {
        const additions = get_ascii_fold_additions(positive_atom);
        if (additions.length > 0) {
          if (is_direct_class) {
            direct_fragment += additions;
            positive_atom = `[${direct_fragment}]`;
          } else {
            positive_atom = compile_character_set_union([
              positive_atom,
              `[${additions}]`
            ]);
          }
        }
      }
      const atom = negated ? is_direct_class ? `[^${direct_fragment}]` : `(?:(?!${positive_atom})${ANY_CODE_POINT})` : positive_atom;
      return {
        atom,
        end: i + 1,
        negated,
        contains_complex_set,
        contains_nested_negated_complex_set
      };
    }
    if (regex.startsWith("&&", i)) {
      if (operand.tail === null) {
        throw new SyntaxError(
          `Malformed character-class intersection with an empty operand at index ${i}`
        );
      }
      operand = create_character_class_operand();
      operands.push(operand);
      i += 2;
      continue;
    }
    if (char === "[") {
      const suffix = regex.slice(i);
      if (EMPTY_NEGATED_POSIX_BRACKET_RE.test(suffix)) {
        throw new SyntaxError(
          `Malformed empty negated POSIX character class at index ${i}`
        );
      }
      const posix = POSIX_BRACKET_RE.exec(suffix);
      if (posix) {
        const [, posix_negated, name] = posix;
        const fragment = POSIX_CLASS_FRAGMENTS.get(name);
        if (fragment === void 0) {
          throw new SyntaxError(
            `Unsupported POSIX character class "${name}" at index ${i}`
          );
        }
        if (ascii_fold && posix_negated && (name === "lower" || name === "upper")) {
          throw new SyntaxError(
            `Unsupported negated POSIX ${name} class inside an inline case-insensitive group`
          );
        }
        if (posix_negated) {
          add_character_class_atom(operand, `[^${fragment}]`, i);
        } else {
          append_character_class_fragment(operand, fragment, true, i);
        }
        i += posix[0].length;
        continue;
      }
      if (UNSUPPORTED_POSIX_BRACKET_RE.test(suffix)) {
        throw new SyntaxError(
          `Unsupported POSIX collating or equivalence bracket expression at index ${i}`
        );
      }
      const nested = parse_character_class(
        regex,
        i,
        ascii_fold,
        false,
        nesting_depth + 1
      );
      add_character_class_atom(
        operand,
        nested.atom,
        i,
        nested.contains_complex_set
      );
      contains_nested_negated_complex_set ||= nested.contains_nested_negated_complex_set || nested.negated && nested.contains_complex_set;
      i = nested.end;
      continue;
    }
    if (char === "-") {
      const is_terminal_literal = regex[i + 1] === "]" || regex.startsWith("&&", i + 1);
      if (operand.tail === "set" && !is_terminal_literal) {
        throw_character_class_range_error(i);
      }
      if (operand.tail === null || operand.tail === "range" || operand.tail === "complete_range" || is_terminal_literal) {
        append_character_class_fragment(operand, "\\-");
      } else {
        operand.fragment += "-";
        operand.tail = "range";
      }
      ++i;
      continue;
    }
    append_character_class_fragment(
      operand,
      char === "^" && operand.fragment.length === 0 ? "\\^" : char
    );
    i += char.length;
  }
  throw new SyntaxError(
    `${operands.length > 1 ? "Unterminated character-class intersection" : "Unterminated character class"} at index ${start}`
  );
};
var rewrite_oniguruma_to_js = (regex) => {
  let out = "";
  let atom_start = -1;
  let last_was_quantifier = false;
  let ascii_fold = false;
  const group_states = [];
  const emit_atom = (text) => {
    atom_start = out.length;
    out += text;
    last_was_quantifier = false;
  };
  for (let i = 0; i < regex.length; ) {
    const char = character_at(regex, i);
    if (char === "\\") {
      const braced = BRACED_ESCAPE_RE.exec(regex.slice(i));
      if (braced) {
        const [text, kind, body] = braced;
        let replacement2 = text;
        if (kind === "x") {
          const code_point_escape = `\\u{${body}}`;
          replacement2 = ascii_fold ? get_ascii_folded_hex_atom(body) ?? code_point_escape : code_point_escape;
        } else if (body === "Word") {
          replacement2 = kind === "p" ? UNICODE_WORD_CLASS : UNICODE_NON_WORD_CLASS;
        }
        emit_atom(replacement2);
        i += text.length;
        continue;
      }
      const fixed_width = FIXED_WIDTH_ESCAPE_RE.exec(regex.slice(i));
      if (fixed_width) {
        const text = fixed_width[0];
        const replacement2 = ascii_fold && text[1] !== "c" ? get_ascii_folded_hex_atom(text.slice(2)) ?? text : text;
        emit_atom(replacement2);
        i += text.length;
        continue;
      }
      if (i + 1 >= regex.length) {
        out += char;
        break;
      }
      const next = character_at(regex, i + 1);
      i += 1 + next.length;
      if (next === "G") {
        continue;
      }
      const raw_whitespace = RAW_WHITESPACE_ESCAPES.get(next);
      if (raw_whitespace !== void 0) {
        emit_atom(raw_whitespace);
        continue;
      }
      const rewrite = ESCAPE_REWRITES.get(next);
      let replacement;
      if (rewrite !== void 0) {
        replacement = rewrite;
      } else if (/[A-Za-z0-9]/.test(next)) {
        replacement = `\\${next}`;
      } else if (JS_SYNTAX_CHARS.includes(next)) {
        replacement = `\\${next}`;
      } else {
        replacement = next;
      }
      emit_atom(replacement);
      continue;
    }
    switch (char) {
      case "[": {
        const parsed = parse_character_class(regex, i, ascii_fold);
        emit_atom(parsed.atom);
        i = parsed.end;
        continue;
      }
      case "]":
        emit_atom("\\]");
        ++i;
        continue;
      case ".":
        emit_atom("[^\\n]");
        ++i;
        continue;
      case "^":
        emit_atom(LINE_START_ANCHOR);
        ++i;
        continue;
      case "$":
        emit_atom(LINE_END_ANCHOR);
        ++i;
        continue;
      case "(": {
        const inline_case_insensitive = regex.startsWith("(?i:", i);
        const source_prefix = inline_case_insensitive ? "(?i:" : GROUP_PREFIX_RE.exec(regex.slice(i))?.[0] ?? "(";
        const output_prefix = inline_case_insensitive ? "(?:" : source_prefix === "(?>" ? "(?:" : source_prefix;
        group_states.push([out.length, ascii_fold]);
        if (inline_case_insensitive) ascii_fold = true;
        out += output_prefix;
        last_was_quantifier = false;
        i += source_prefix.length;
        continue;
      }
      case ")":
        out += char;
        [atom_start, ascii_fold] = group_states.pop() ?? [-1, false];
        last_was_quantifier = false;
        ++i;
        continue;
      case "|":
        out += char;
        atom_start = -1;
        last_was_quantifier = false;
        ++i;
        continue;
      case "{": {
        const quant = QUANTIFIER_BRACE_RE.exec(regex.slice(i));
        if (!quant || atom_start < 0) {
          emit_atom("\\{");
          ++i;
          continue;
        }
        const body = quant[1].startsWith(",") ? `0${quant[1]}` : quant[1];
        i += quant[0].length;
        const following = regex[i];
        if (following === "+" || following === "*") {
          out = `${out.slice(0, atom_start)}(?:${out.slice(atom_start)}{${body}})${following}`;
          ++i;
        } else {
          out += `{${body}}`;
        }
        last_was_quantifier = true;
        continue;
      }
      case "}":
        emit_atom("\\}");
        ++i;
        continue;
      case "+":
        if (last_was_quantifier) {
          ++i;
          continue;
        }
        out += char;
        last_was_quantifier = true;
        ++i;
        continue;
      case "*":
      case "?":
        out += char;
        last_was_quantifier = true;
        ++i;
        continue;
      default:
        emit_atom(
          ascii_fold && is_ascii_letter(char) ? `[${char.toLowerCase()}${char.toUpperCase()}]` : char
        );
        i += char.length;
        continue;
    }
  }
  return out;
};
var escape_reg_exp = (string) => string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
var text_encoder;
function get_text_encoder() {
  text_encoder ??= new TextEncoder();
  return text_encoder;
}
var BYTE_TOKENS = Array.from(
  { length: 256 },
  (_, i) => `<0x${i.toString(16).toUpperCase().padStart(2, "0")}>`
);
var model_byte_vocab = (vocab) => new Set(BYTE_TOKENS.filter((token) => vocab.has(token)));
var byte_fallback_tokens = (text, vocab, encoder = get_text_encoder()) => {
  const bytes = encoder.encode(text);
  const byte_tokens = new Array(bytes.length);
  for (let i = 0; i < bytes.length; ++i) {
    const token = BYTE_TOKENS[bytes[i]];
    if (!vocab.has(token)) {
      return null;
    }
    byte_tokens[i] = token;
  }
  return byte_tokens;
};
var is_chinese_char = (cp) => cp >= 19968 && cp <= 40959 || cp >= 13312 && cp <= 19903 || cp >= 131072 && cp <= 173791 || cp >= 173824 && cp <= 177983 || cp >= 177984 && cp <= 178207 || cp >= 178208 && cp <= 183983 || cp >= 63744 && cp <= 64255 || cp >= 194560 && cp <= 195103;
var is_integral_number = (x) => Number.isInteger(x) || typeof x === "bigint";
var len = (s) => {
  let length = s.length;
  for (let i = 0; i < s.length - 1; ++i) {
    if (s.codePointAt(i) > 65535) {
      --length;
      ++i;
    }
  }
  return length;
};
var lowercase_and_remove_accents = (text) => text.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
var lowercase = (text) => text.replaceAll("\u03A3", "\u03C3").toLowerCase();
var validate_object = (obj, name, required_keys = []) => {
  if (!obj || Array.isArray(obj) || typeof obj !== "object") {
    return `${name} must be a valid object`;
  }
  for (const key of required_keys) {
    if (!(key in obj)) {
      return `${name} must contain a "${key}" property`;
    }
  }
  return null;
};
var whitespace_split = (text) => text.match(/\P{White_Space}+/gu) || [];
function collapse_python_whitespace(text) {
  return text.match(/[^\p{White_Space}\u001c-\u001f]+/gu)?.join(" ") ?? "";
}
var PYTHON_WHITESPACE = /[\p{White_Space}\u001c-\u001f]/u;
function python_strip_bounds(text, strip_left = true) {
  let start = 0;
  let end = text.length;
  if (strip_left) {
    while (start < end && PYTHON_WHITESPACE.test(text[start])) ++start;
  }
  while (end > start && PYTHON_WHITESPACE.test(text[end - 1])) --end;
  return [start, end];
}

// src/utils/Callable.ts
var Callable = class {
  /**
   * Creates a new instance of the Callable class.
   */
  constructor() {
    const closure = function(...args) {
      return closure._call(...args);
    };
    return Object.setPrototypeOf(closure, new.target.prototype);
  }
};
var Callable_default = Callable;

// src/core/Decoder.ts
var Decoder = class extends Callable_default {
  /**
   * Creates an instance of `Decoder`.
   * @param config The configuration object.
   **/
  constructor(config) {
    super();
    this.config = config;
    this.added_tokens = [];
    this.end_of_word_suffix = null;
    this.trim_offsets = "trim_offsets" in config ? config.trim_offsets : false;
  }
  /**
   * Calls the `decode` method.
   *
   * @param tokens The list of tokens.
   * @returns The decoded string.
   */
  _call(tokens) {
    return this.decode(tokens);
  }
  /**
   * Decodes a list of tokens.
   * @param tokens The list of tokens.
   * @returns The decoded string.
   */
  decode(tokens) {
    return this.decode_chain(tokens).join("");
  }
};
var Decoder_default = Decoder;

// src/static/constants.ts
var BYTES_TO_UNICODE = (() => {
  const bs = [
    ...Array.from(
      { length: "~".charCodeAt(0) - "!".charCodeAt(0) + 1 },
      (_, i) => i + "!".charCodeAt(0)
    ),
    ...Array.from(
      { length: "\xAC".charCodeAt(0) - "\xA1".charCodeAt(0) + 1 },
      (_, i) => i + "\xA1".charCodeAt(0)
    ),
    ...Array.from(
      { length: "\xFF".charCodeAt(0) - "\xAE".charCodeAt(0) + 1 },
      (_, i) => i + "\xAE".charCodeAt(0)
    )
  ];
  const cs = bs.slice();
  let n = 0;
  for (let b = 0; b < 256; ++b) {
    if (!bs.includes(b)) {
      bs.push(b);
      cs.push(256 + n);
      n += 1;
    }
  }
  const ccs = cs.map((n2) => String.fromCharCode(n2));
  return Object.fromEntries(bs.map((b, i) => [b, ccs[i]]));
})();
var reverse_dictionary = (data) => Object.fromEntries(Object.entries(data).map(([key, value]) => [value, key]));
var UNICODE_TO_BYTES = reverse_dictionary(BYTES_TO_UNICODE);
var PUNCTUATION_REGEX = "\\p{P}\\u0021-\\u002F\\u003A-\\u0040\\u005B-\\u0060\\u007B-\\u007E";
var UNICODE_9_MARKS = "\u0300-\u036F\u0483-\u0489\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED\u0711\u0730-\u074A\u07A6-\u07B0\u07EB-\u07F3\u0816-\u0819\u081B-\u0823\u0825-\u0827\u0829-\u082D\u0859-\u085B\u08D4-\u08E1\u08E3-\u0903\u093A-\u093C\u093E-\u094F\u0951-\u0957\u0962\u0963\u0981-\u0983\u09BC\u09BE-\u09C4\u09C7\u09C8\u09CB-\u09CD\u09D7\u09E2\u09E3\u0A01-\u0A03\u0A3C\u0A3E-\u0A42\u0A47\u0A48\u0A4B-\u0A4D\u0A51\u0A70\u0A71\u0A75\u0A81-\u0A83\u0ABC\u0ABE-\u0AC5\u0AC7-\u0AC9\u0ACB-\u0ACD\u0AE2\u0AE3\u0B01-\u0B03\u0B3C\u0B3E-\u0B44\u0B47\u0B48\u0B4B-\u0B4D\u0B56\u0B57\u0B62\u0B63\u0B82\u0BBE-\u0BC2\u0BC6-\u0BC8\u0BCA-\u0BCD\u0BD7\u0C00-\u0C03\u0C3E-\u0C44\u0C46-\u0C48\u0C4A-\u0C4D\u0C55\u0C56\u0C62\u0C63\u0C81-\u0C83\u0CBC\u0CBE-\u0CC4\u0CC6-\u0CC8\u0CCA-\u0CCD\u0CD5\u0CD6\u0CE2\u0CE3\u0D01-\u0D03\u0D3E-\u0D44\u0D46-\u0D48\u0D4A-\u0D4D\u0D57\u0D62\u0D63\u0D82\u0D83\u0DCA\u0DCF-\u0DD4\u0DD6\u0DD8-\u0DDF\u0DF2\u0DF3\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u0EB1\u0EB4-\u0EB9\u0EBB\u0EBC\u0EC8-\u0ECD\u0F18\u0F19\u0F35\u0F37\u0F39\u0F3E\u0F3F\u0F71-\u0F84\u0F86\u0F87\u0F8D-\u0F97\u0F99-\u0FBC\u0FC6\u102B-\u103E\u1056-\u1059\u105E-\u1060\u1062-\u1064\u1067-\u106D\u1071-\u1074\u1082-\u108D\u108F\u109A-\u109D\u135D-\u135F\u1712-\u1714\u1732-\u1734\u1752\u1753\u1772\u1773\u17B4-\u17D3\u17DD\u180B-\u180D\u1885\u1886\u18A9\u1920-\u192B\u1930-\u193B\u1A17-\u1A1B\u1A55-\u1A5E\u1A60-\u1A7C\u1A7F\u1AB0-\u1ABE\u1B00-\u1B04\u1B34-\u1B44\u1B6B-\u1B73\u1B80-\u1B82\u1BA1-\u1BAD\u1BE6-\u1BF3\u1C24-\u1C37\u1CD0-\u1CD2\u1CD4-\u1CE8\u1CED\u1CF2-\u1CF4\u1CF8\u1CF9\u1DC0-\u1DF5\u1DFB-\u1DFF\u20D0-\u20F0\u2CEF-\u2CF1\u2D7F\u2DE0-\u2DFF\u302A-\u302F\u3099\u309A\uA66F-\uA672\uA674-\uA67D\uA69E\uA69F\uA6F0\uA6F1\uA802\uA806\uA80B\uA823-\uA827\uA880\uA881\uA8B4-\uA8C5\uA8E0-\uA8F1\uA926-\uA92D\uA947-\uA953\uA980-\uA983\uA9B3-\uA9C0\uA9E5\uAA29-\uAA36\uAA43\uAA4C\uAA4D\uAA7B-\uAA7D\uAAB0\uAAB2-\uAAB4\uAAB7\uAAB8\uAABE\uAABF\uAAC1\uAAEB-\uAAEF\uAAF5\uAAF6\uABE3-\uABEA\uABEC\uABED\uFB1E\uFE00-\uFE0F\uFE20-\uFE2F\u{101FD}\u{102E0}\u{10376}-\u{1037A}\u{10A01}-\u{10A03}\u{10A05}\u{10A06}\u{10A0C}-\u{10A0F}\u{10A38}-\u{10A3A}\u{10A3F}\u{10AE5}\u{10AE6}\u{11000}-\u{11002}\u{11038}-\u{11046}\u{1107F}-\u{11082}\u{110B0}-\u{110BA}\u{11100}-\u{11102}\u{11127}-\u{11134}\u{11173}\u{11180}-\u{11182}\u{111B3}-\u{111C0}\u{111CA}-\u{111CC}\u{1122C}-\u{11237}\u{1123E}\u{112DF}-\u{112EA}\u{11300}-\u{11303}\u{1133C}\u{1133E}-\u{11344}\u{11347}\u{11348}\u{1134B}-\u{1134D}\u{11357}\u{11362}\u{11363}\u{11366}-\u{1136C}\u{11370}-\u{11374}\u{11435}-\u{11446}\u{114B0}-\u{114C3}\u{115AF}-\u{115B5}\u{115B8}-\u{115C0}\u{115DC}\u{115DD}\u{11630}-\u{11640}\u{116AB}-\u{116B7}\u{1171D}-\u{1172B}\u{11C2F}-\u{11C36}\u{11C38}-\u{11C3F}\u{11C92}-\u{11CA7}\u{11CA9}-\u{11CB6}\u{16AF0}-\u{16AF4}\u{16B30}-\u{16B36}\u{16F51}-\u{16F7E}\u{16F8F}-\u{16F92}\u{1BC9D}\u{1BC9E}\u{1D165}-\u{1D169}\u{1D16D}-\u{1D172}\u{1D17B}-\u{1D182}\u{1D185}-\u{1D18B}\u{1D1AA}-\u{1D1AD}\u{1D242}-\u{1D244}\u{1DA00}-\u{1DA36}\u{1DA3B}-\u{1DA6C}\u{1DA75}\u{1DA84}\u{1DA9B}-\u{1DA9F}\u{1DAA1}-\u{1DAAF}\u{1E000}-\u{1E006}\u{1E008}-\u{1E018}\u{1E01B}-\u{1E021}\u{1E023}\u{1E024}\u{1E026}-\u{1E02A}\u{1E8D0}-\u{1E8D6}\u{1E944}-\u{1E94A}\u{E0100}-\u{E01EF}";

// src/core/decoder/ByteLevel.ts
var ByteLevel = class extends Decoder_default {
  /**
   * Create a `ByteLevelDecoder` object.
   */
  constructor(config) {
    super(config);
    this.byte_decoder = UNICODE_TO_BYTES;
    this.text_decoder = new TextDecoder("utf-8", {
      fatal: false,
      // eslint-disable-next-line @typescript-eslint/naming-convention
      ignoreBOM: true
    });
    this.end_of_word_suffix = null;
  }
  /**
   * Convert an array of tokens to string by decoding each byte.
   * @param tokens Array of tokens to be decoded.
   * @returns The decoded string.
   */
  convert_tokens_to_string(tokens) {
    return this.text_decoder.decode(to_bytes(this, tokens.join("")));
  }
  decode_chain(tokens) {
    return decode_byte_runs(this, tokens);
  }
};
var ByteLevel_default = ByteLevel;
function to_bytes(decoder, text) {
  return Uint8Array.from(text, (c) => decoder.byte_decoder[c]);
}
function decode_byte_runs(decoder, tokens, stream, final = true) {
  const sub_texts = [];
  let run = [];
  const flush = (end) => {
    if (stream) sub_texts.push(stream(run, end));
    else if (run.length) sub_texts.push(decoder.convert_tokens_to_string(run));
    run = [];
  };
  for (const token of tokens) {
    if (decoder.added_tokens.some((x) => x.content === token)) {
      flush(true);
      sub_texts.push(token);
    } else {
      run.push(token);
    }
  }
  flush(final);
  return sub_texts;
}
function create_byte_level_stream(decoder) {
  if (decoder.convert_tokens_to_string !== ByteLevel.prototype.convert_tokens_to_string || Object.getPrototypeOf(decoder.text_decoder) !== TextDecoder.prototype || decoder.text_decoder.decode !== TextDecoder.prototype.decode)
    return null;
  const utf8 = new TextDecoder(
    decoder.text_decoder.encoding,
    decoder.text_decoder
  );
  let surrogate = "";
  const convert = (tokens, final) => {
    let text = surrogate + tokens.join("");
    surrogate = !final && /[\uD800-\uDBFF]$/.test(text) ? text.slice(-1) : "";
    if (surrogate) text = text.slice(0, -1);
    return utf8.decode(to_bytes(decoder, text), { stream: !final });
  };
  return (tokens, final) => decode_byte_runs(decoder, tokens, convert, final).join("");
}

// src/core/decoder/positional_transforms.ts
function decode_wordpiece_token(decoder, token, is_first) {
  if (!is_first) {
    const prefix = decoder.config.prefix ?? "##";
    token = token.startsWith(prefix) ? token.slice(prefix.length) : " " + token;
  }
  return decoder.cleanup ? clean_up_wordpiece(token) : token;
}
function decode_metaspace_token(decoder, token, is_first) {
  const drop_markers = is_first && decoder.config.prepend_scheme !== "never";
  return token.replaceAll(decoder.replacement, drop_markers ? "" : " ");
}

// src/core/decoder/WordPiece.ts
var WordPiece = class extends Decoder_default {
  /**
   * Creates a new instance of WordPieceDecoder.
   * @param config The configuration object.
   */
  constructor(config) {
    super(config);
    this.cleanup = config.cleanup ?? true;
  }
  decode_chain(tokens) {
    return tokens.map(
      (token, i) => decode_wordpiece_token(this, token, i === 0)
    );
  }
};
var WordPiece_default = WordPiece;

// src/core/decoder/Metaspace.ts
var Metaspace = class extends Decoder_default {
  /**
   * Constructs a new MetaspaceDecoder object.
   * @param config The configuration object for the MetaspaceDecoder.
   */
  constructor(config) {
    super(config);
    this.replacement = config.replacement ?? "\u2581";
  }
  decode_chain(tokens) {
    return tokens.map(
      (token, i) => decode_metaspace_token(this, token, i === 0)
    );
  }
};
var Metaspace_default = Metaspace;

// src/core/decoder/Fuse.ts
var Fuse = class extends Decoder_default {
  decode_chain(tokens) {
    return [tokens.join("")];
  }
};
var Fuse_default = Fuse;

// src/core/decoder/Strip.ts
var Strip = class extends Decoder_default {
  constructor(config) {
    super(config);
    this.content = config.content ?? "";
    this.start = config.start ?? 0;
    this.stop = config.stop ?? 0;
  }
  decode_chain(tokens) {
    return tokens.map((token) => {
      let start_cut = 0;
      for (let i = 0; i < this.start; ++i) {
        if (token[i] === this.content) {
          start_cut = i + 1;
          continue;
        } else {
          break;
        }
      }
      let stop_cut = token.length;
      for (let i = 0; i < this.stop; ++i) {
        const index = token.length - i - 1;
        if (token[index] === this.content) {
          stop_cut = index;
          continue;
        } else {
          break;
        }
      }
      return token.slice(start_cut, stop_cut);
    });
  }
};
var Strip_default = Strip;

// src/core/decoder/Replace.ts
var Replace = class extends Decoder_default {
  /**
   * @param config The configuration object for the decoder.
   */
  constructor(config) {
    super(config);
    this.pattern = create_pattern(this.config.pattern);
  }
  decode_chain(tokens) {
    const content = this.config.content ?? "";
    const pattern = this.pattern;
    return pattern === null ? tokens : tokens.map((token) => token.replaceAll(pattern, content));
  }
};
var Replace_default = Replace;

// src/core/DecodeStream.ts
function replace_stage(pattern, replacement) {
  let pending = "";
  return (text, final) => {
    const parts = (pending + text).split(pattern);
    const tail = parts.pop();
    pending = "";
    if (!final) {
      for (let n = Math.min(pattern.length - 1, tail.length); n > 0; --n) {
        if (tail.endsWith(pattern.slice(0, n))) {
          pending = tail.slice(-n);
          break;
        }
      }
    }
    parts.push(tail.slice(0, tail.length - pending.length));
    return parts.join(replacement);
  };
}
function trim_stage() {
  let started = false;
  let whitespace = "";
  return (text, final) => {
    const [start, end] = python_strip_bounds(text, !started);
    if (start === end) {
      if (final) whitespace = "";
      else if (started) whitespace += text;
      return "";
    }
    started = true;
    const delta = whitespace + text.slice(start, end);
    whitespace = final ? "" : text.slice(end);
    return delta;
  };
}
function positional_stage(transform) {
  let is_first = true;
  return (tokens) => tokens.map((token) => {
    const text = transform(token, is_first);
    is_first = false;
    return text;
  }).join("");
}
var whole_batch = (decoder) => (tokens) => decoder(tokens);
var stage_factories = /* @__PURE__ */ new Map([
  [
    WordPiece_default.prototype,
    (d) => positional_stage(
      (token, is_first) => decode_wordpiece_token(d, token, is_first)
    )
  ],
  [
    Metaspace_default.prototype,
    (d) => positional_stage(
      (token, is_first) => decode_metaspace_token(d, token, is_first)
    )
  ],
  [ByteLevel_default.prototype, (d) => create_byte_level_stream(d)],
  [Fuse_default.prototype, whole_batch],
  [Strip_default.prototype, whole_batch],
  [Replace_default.prototype, whole_batch]
]);
function incremental_token_stage(decoder) {
  if (!decoder)
    return positional_stage(
      (token, is_first) => is_first ? token : " " + token
    );
  const prototype = Object.getPrototypeOf(decoder);
  const factory = stage_factories.get(prototype);
  if (!factory || decoder._call !== prototype._call || decoder.decode !== prototype.decode || decoder.decode_chain !== prototype.decode_chain) {
    return null;
  }
  return factory(decoder);
}
function create_decode_stream(decoder, get_tokens, cleanup, skip_special_tokens) {
  const decode = incremental_token_stage(decoder);
  if (!decode) return null;
  const stages2 = [];
  if (decoder?.end_of_word_suffix) {
    stages2.push(replace_stage(decoder.end_of_word_suffix, " "));
    if (skip_special_tokens) stages2.push(trim_stage());
  }
  if (cleanup) {
    for (const [from, to] of cleanup_rules)
      stages2.push(replace_stage(from, to));
  }
  let closed = false;
  const apply = (tokens, final) => {
    if (closed) throw new Error("Decode stream is closed.");
    closed = final;
    const delta = decode(tokens, final);
    if (!final && delta === "") return "";
    return stages2.reduce((text, stage) => stage(text, final), delta);
  };
  return {
    step(ids) {
      const batch = typeof ids === "number" || typeof ids === "bigint" ? [ids] : ids;
      if (!Array.isArray(batch) || !batch.length || !batch.every(is_integral_number)) {
        throw new Error("Expected one or more integer token IDs.");
      }
      return apply(get_tokens(batch), false);
    },
    finish: () => apply([], true)
  };
}

// src/core/Normalizer.ts
var Normalizer = class extends Callable_default {
  /**
   * @param config The configuration object for the normalizer.
   */
  constructor(config) {
    super();
    this.config = config;
  }
  /**
   * Alias for {@link Normalizer#normalize}.
   * @param text The text to normalize.
   * @returns The normalized text.
   */
  _call(text) {
    return this.normalize(text);
  }
};
var Normalizer_default = Normalizer;

// src/core/normalizer/BertNormalizer.ts
var BertNormalizer = class extends Normalizer_default {
  /**
   * Adds whitespace around any CJK (Chinese, Japanese, or Korean) character in the input text.
   *
   * @param text The input text to tokenize.
   * @returns The tokenized text with whitespace added around CJK characters.
   */
  tokenize_chinese_chars(text) {
    const output = [];
    for (let i = 0; i < text.length; ++i) {
      const char = text[i];
      const cp = char.charCodeAt(0);
      if (is_chinese_char(cp)) {
        output.push(" ");
        output.push(char);
        output.push(" ");
      } else {
        output.push(char);
      }
    }
    return output.join("");
  }
  /**
   * Strips accents from the given text.
   * @param text The text to strip accents from.
   * @returns The text with accents removed.
   */
  strip_accents(text) {
    return text.normalize("NFD").replace(/\p{Mn}/gu, "");
  }
  /**
   * Checks whether `char` is a control character.
   * @param char The character to check.
   * @returns Whether `char` is a control character.
   */
  is_control(char) {
    switch (char) {
      case "	":
      case "\n":
      case "\r":
        return false;
      default:
        return /^\p{Cc}|\p{Cf}|\p{Co}|\p{Cs}$/u.test(char);
    }
  }
  /**
   * Performs invalid character removal and whitespace cleanup on text.
   * @param text The text to clean.
   * @returns The cleaned text.
   */
  clean_text(text) {
    const output = [];
    for (const char of text) {
      const cp = char.charCodeAt(0);
      if (cp === 0 || cp === 65533 || this.is_control(char)) {
        continue;
      }
      if (/^\s$/.test(char)) {
        output.push(" ");
      } else {
        output.push(char);
      }
    }
    return output.join("");
  }
  /**
   * Normalizes the given text based on the configuration.
   * @param text The text to normalize.
   * @returns The normalized text.
   */
  normalize(text) {
    if (this.config.clean_text) {
      text = this.clean_text(text);
    }
    if (this.config.handle_chinese_chars) {
      text = this.tokenize_chinese_chars(text);
    }
    if (this.config.lowercase) {
      text = lowercase(text);
      if (this.config.strip_accents !== false) {
        text = this.strip_accents(text);
      }
    } else if (this.config.strip_accents) {
      text = this.strip_accents(text);
    }
    return text;
  }
};
var BertNormalizer_default = BertNormalizer;

// src/core/normalizer/Precompiled.ts
var DoubleArray = class _DoubleArray {
  constructor(units) {
    this.units = units;
  }
  static has_leaf(unit) {
    return (unit >>> 8 & 1) === 1;
  }
  static value(unit) {
    return unit & 2147483647;
  }
  static label(unit) {
    return unit & (2147483648 | 255);
  }
  static offset(unit) {
    return unit >>> 10 << ((unit & 1 << 9) >>> 6);
  }
  /** Values of every key in the trie that is a prefix of `key`, shortest first. */
  common_prefix_search(key) {
    const results = [];
    let node_pos = 0;
    let unit = this.units[node_pos];
    node_pos ^= _DoubleArray.offset(unit);
    for (const c of key) {
      if (c === 0) break;
      node_pos ^= c;
      unit = this.units[node_pos];
      if (unit === void 0 || _DoubleArray.label(unit) >>> 0 !== c)
        return results;
      node_pos ^= _DoubleArray.offset(unit);
      if (_DoubleArray.has_leaf(unit)) {
        const leaf = this.units[node_pos];
        if (leaf === void 0 || (leaf & 2147483648) === 0) {
          throw new Error("Invalid precompiled_charsmap: invalid trie leaf");
        }
        results.push(_DoubleArray.value(leaf));
      }
    }
    return results;
  }
};
var decode_base64 = (b64) => {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; ++i) bytes[i] = binary.charCodeAt(i);
  return bytes;
};
var MAX_CACHE_SIZE = 16384;
var MAX_CACHED_RESULT_BYTES = 64;
var utf8_length = (s) => {
  let n = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    n += cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
  }
  return n;
};
var CharsMap = class {
  constructor(charsmap) {
    this.cache = /* @__PURE__ */ new Map();
    if (typeof Intl === "undefined" || typeof Intl.Segmenter !== "function") {
      throw new Error(
        "Precompiled charsmap requires Intl.Segmenter. Install a grapheme segmenter polyfill before creating the tokenizer."
      );
    }
    if (typeof TextEncoder !== "function") {
      throw new Error("Precompiled charsmap requires TextEncoder.");
    }
    if (typeof TextDecoder !== "function") {
      throw new Error("Precompiled charsmap requires TextDecoder.");
    }
    const bytes = decode_base64(charsmap);
    if (bytes.byteLength < 4) {
      throw new Error("Invalid precompiled_charsmap: truncated header");
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const trie_size = view.getUint32(0, true);
    if (trie_size < 4 || trie_size % 4 !== 0 || trie_size > bytes.byteLength - 4) {
      throw new Error("Invalid precompiled_charsmap: invalid trie size");
    }
    const units = new Uint32Array(trie_size / 4);
    for (let i = 0; i < units.length; ++i)
      units[i] = view.getUint32(4 + i * 4, true);
    this.trie = new DoubleArray(units);
    this.normalized = bytes.subarray(4 + trie_size);
    this.segmenter = new Intl.Segmenter(void 0, { granularity: "grapheme" });
    this.encoder = new TextEncoder();
    this.decoder = new TextDecoder("utf-8", {
      fatal: true,
      // eslint-disable-next-line @typescript-eslint/naming-convention
      ignoreBOM: true
    });
    try {
      this.decoder.decode(this.normalized);
    } catch {
      throw new Error(
        "Invalid precompiled_charsmap: invalid UTF-8 in replacement table"
      );
    }
  }
  /** Replacement for `chunk` if a charsmap key is a prefix of it, else `null`. */
  transform(chunk) {
    const results = this.trie.common_prefix_search(this.encoder.encode(chunk));
    if (results.length === 0) return null;
    const start = results[0];
    if (start >= this.normalized.byteLength || (this.normalized[start] & 192) === 128) {
      throw new Error(
        "Invalid precompiled_charsmap: invalid replacement offset"
      );
    }
    const end = this.normalized.indexOf(0, start);
    if (end === -1) {
      throw new Error("Invalid precompiled_charsmap: unterminated replacement");
    }
    return this.decoder.decode(this.normalized.subarray(start, end));
  }
  normalize_characters(grapheme) {
    let out = "";
    for (const ch of grapheme) out += this.transform(ch) ?? ch;
    return out;
  }
  /** Only short graphemes qualify for whole-cluster prefix lookup and caching. */
  normalize_grapheme(grapheme) {
    if (utf8_length(grapheme) >= 6) return this.normalize_characters(grapheme);
    const cached = this.cache.get(grapheme);
    if (cached !== void 0) return cached;
    const out = this.transform(grapheme) ?? this.normalize_characters(grapheme);
    if (utf8_length(out) <= MAX_CACHED_RESULT_BYTES) {
      if (this.cache.size >= MAX_CACHE_SIZE) this.cache.clear();
      this.cache.set(grapheme, out);
    }
    return out;
  }
  normalize(text) {
    let out = "";
    for (const { segment } of this.segmenter.segment(text)) {
      out += this.normalize_grapheme(segment);
    }
    return out;
  }
};
var Precompiled = class extends Normalizer_default {
  constructor(config) {
    super(config);
    this.charsmap = config.precompiled_charsmap ?? null;
    this.map = this.charsmap ? new CharsMap(this.charsmap) : null;
  }
  normalize(text) {
    return this.map ? this.map.normalize(text) : this.approximate_nmt_nfkc(text);
  }
  /**
   * Approximation of SentencePiece's default `nmt_nfkc` rule, used only when no charsmap is provided.
   * See https://github.com/google/sentencepiece/blob/master/doc/normalization.md
   */
  approximate_nmt_nfkc(text) {
    text = text.replace(
      /[\u0001-\u0008\u000B\u000E-\u001F\u007F\u008F\u009F]/gm,
      ""
    );
    text = text.replace(
      /[\u0009\u000A\u000C\u000D\u00A0\u1680\u2000-\u200F\u2028\u2029\u202F\u205F\u2581\u3000\uFEFF\uFFFD]/gm,
      " "
    );
    if (text.includes("\uFF5E")) {
      const parts = text.split("\uFF5E");
      return parts.map((part) => part.normalize("NFKC")).join("\uFF5E");
    }
    return text.normalize("NFKC");
  }
};
var Precompiled_default = Precompiled;

// src/core/normalizer/Sequence.ts
var Sequence = class extends Normalizer_default {
  /**
   * Create a new instance of NormalizerSequence.
   * @param config The configuration object.
   */
  constructor(config) {
    super(config);
    this.normalizers = (config.normalizers ?? []).map(
      (x) => create_normalizer_default(x)
    );
  }
  /**
   * Apply a sequence of Normalizers to the input text.
   * @param text The text to normalize.
   * @returns The normalized text.
   */
  normalize(text) {
    return this.normalizers.reduce((t, normalizer) => {
      return normalizer ? normalizer.normalize(t) : t;
    }, text);
  }
};
var Sequence_default = Sequence;

// src/core/normalizer/Replace.ts
var Replace2 = class extends Normalizer_default {
  /**
   * @param config The configuration object for the normalizer.
   */
  constructor(config) {
    super(config);
    this.pattern = create_pattern(this.config.pattern ?? {});
  }
  /**
   * Normalize the input text by replacing the pattern with the content.
   * @param text The input text to be normalized.
   * @returns The normalized text after replacing the pattern with the content.
   */
  normalize(text) {
    return this.pattern === null ? text : text.replaceAll(this.pattern, this.config.content ?? "");
  }
};
var Replace_default2 = Replace2;

// src/core/normalizer/UnicodeNormalizer.ts
var UnicodeNormalizer = class extends Normalizer_default {
  constructor() {
    super(...arguments);
    /**
     * The Unicode normalization form to apply.
     * Should be one of: 'NFC', 'NFD', 'NFKC', or 'NFKD'.
     */
    this.form = "NFC";
  }
  /**
   * Normalize the input text by applying Unicode normalization.
   * @param text The input text to be normalized.
   * @returns The normalized text.
   */
  normalize(text) {
    text = text.normalize(this.form);
    return text;
  }
};
var UnicodeNormalizer_default = UnicodeNormalizer;

// src/core/normalizer/NFC.ts
var NFC = class extends UnicodeNormalizer_default {
  constructor() {
    super(...arguments);
    this.form = "NFC";
  }
};
var NFC_default = NFC;

// src/core/normalizer/NFD.ts
var NFD = class extends UnicodeNormalizer_default {
  constructor() {
    super(...arguments);
    this.form = "NFD";
  }
};
var NFD_default = NFD;

// src/core/normalizer/NFKC.ts
var NFKC = class extends UnicodeNormalizer_default {
  constructor() {
    super(...arguments);
    this.form = "NFKC";
  }
};
var NFKC_default = NFKC;

// src/core/normalizer/NFKD.ts
var NFKD = class extends UnicodeNormalizer_default {
  constructor() {
    super(...arguments);
    this.form = "NFKD";
  }
};
var NFKD_default = NFKD;

// src/core/normalizer/Strip.ts
var WHITE_SPACE = /\p{White_Space}/u;
var Strip2 = class extends Normalizer_default {
  /**
   * Strip leading and/or trailing whitespace from the input text.
   * @param text The input text.
   * @returns The normalized text.
   */
  normalize(text) {
    let start = 0;
    let end = text.length;
    if (this.config.strip_left) {
      while (start < end && WHITE_SPACE.test(text[start])) ++start;
    }
    if (this.config.strip_right) {
      while (end > start && WHITE_SPACE.test(text[end - 1])) --end;
    }
    return start === 0 && end === text.length ? text : text.slice(start, end);
  }
};
var Strip_default2 = Strip2;

// src/core/normalizer/StripAccents.ts
var MARKS = new RegExp(`[${UNICODE_9_MARKS}]`, "gu");
var StripAccents = class extends Normalizer_default {
  normalize(text) {
    return text.replace(MARKS, "");
  }
};
var StripAccents_default = StripAccents;

// src/core/normalizer/Lowercase.ts
var Lowercase = class extends Normalizer_default {
  /**
   * Lowercases the input string.
   * @param {string} text The text to normalize.
   * @returns {string} The normalized text.
   */
  normalize(text) {
    return lowercase(text);
  }
};
var Lowercase_default = Lowercase;

// src/core/normalizer/Prepend.ts
var Prepend = class extends Normalizer_default {
  /**
   * Prepends the input string, unless it is empty (like the Rust implementation).
   * @param text The text to normalize.
   * @returns The normalized text.
   */
  normalize(text) {
    return text === "" ? text : this.config.prepend + text;
  }
};
var Prepend_default = Prepend;

// src/core/normalizer/create_normalizer.ts
function create_normalizer(config) {
  if (config === null) return null;
  switch (config.type) {
    case "BertNormalizer":
      return new BertNormalizer_default(config);
    case "Precompiled":
      return new Precompiled_default(config);
    case "Sequence":
      return new Sequence_default(config);
    case "Replace":
      return new Replace_default2(config);
    case "NFC":
      return new NFC_default(config);
    case "NFD":
      return new NFD_default(config);
    case "NFKC":
      return new NFKC_default(config);
    case "NFKD":
      return new NFKD_default(config);
    case "Strip":
      return new Strip_default2(config);
    case "StripAccents":
      return new StripAccents_default(config);
    case "Lowercase":
      return new Lowercase_default(config);
    case "Prepend":
      return new Prepend_default(config);
    default:
      throw new Error(`Unknown Normalizer type: ${config.type}`);
  }
}
var create_normalizer_default = create_normalizer;

// src/core/PreTokenizer.ts
var PreTokenizer = class extends Callable_default {
  /**
   * Tokenizes the given text into pre-tokens.
   * @param text The text or array of texts to pre-tokenize.
   * @param options Additional options for the pre-tokenization logic.
   * @returns An array of pre-tokens.
   */
  pre_tokenize(text, options) {
    return (Array.isArray(text) ? text.map((x) => this.pre_tokenize_text(x, options)) : this.pre_tokenize_text(text, options)).flat();
  }
  /**
   * Alias for {@link PreTokenizer#pre_tokenize}.
   * @param text The text or array of texts to pre-tokenize.
   * @param options Additional options for the pre-tokenization logic.
   * @returns An array of pre-tokens.
   */
  _call(text, options) {
    return this.pre_tokenize(text, options);
  }
};
var PreTokenizer_default = PreTokenizer;

// src/core/preTokenizer/ByteLevel.ts
var ByteLevel2 = class extends PreTokenizer_default {
  /**
   * Creates a new instance of the `ByteLevelPreTokenizer` class.
   * @param config The configuration object.
   */
  constructor(config) {
    super();
    this.config = config;
    this.add_prefix_space = this.config.add_prefix_space ?? false;
    this.trim_offsets = this.config.trim_offsets ?? false;
    this.use_regex = this.config.use_regex ?? true;
    this.pattern = /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\p{White_Space}\p{L}\p{N}]+|\p{White_Space}+(?!\P{White_Space})|\p{White_Space}+/gu;
    this.byte_encoder = BYTES_TO_UNICODE;
    this.text_encoder = new TextEncoder();
  }
  /**
   * Tokenizes a single piece of text using byte-level tokenization.
   * @param text The text to tokenize.
   * @param options Additional options for the pre-tokenization logic.
   * @returns An array of tokens.
   */
  pre_tokenize_text(text, options) {
    if (this.add_prefix_space && !text.startsWith(" ")) {
      text = " " + text;
    }
    const tokens = this.use_regex ? text.match(this.pattern) || [] : [text];
    return tokens.map(
      (token) => Array.from(
        this.text_encoder.encode(token),
        (byte) => this.byte_encoder[byte]
      ).join("")
    );
  }
};
var ByteLevel_default2 = ByteLevel2;

// src/core/preTokenizer/Whitespace.ts
var PATTERN = /[\p{Alphabetic}\p{M}\p{Nd}\p{Pc}\p{Join_Control}]+|[^\p{Alphabetic}\p{M}\p{Nd}\p{Pc}\p{Join_Control}\p{White_Space}]+/gu;
var Whitespace = class extends PreTokenizer_default {
  /**
   * Pre-tokenizes the input text by splitting it on word boundaries.
   * @param text The text to be pre-tokenized.
   * @param options Additional options for the pre-tokenization logic.
   * @returns An array of tokens produced by splitting the input text on whitespace.
   */
  pre_tokenize_text(text, options) {
    return text.match(PATTERN) || [];
  }
};
var Whitespace_default = Whitespace;

// src/core/preTokenizer/Metaspace.ts
var Metaspace2 = class extends PreTokenizer_default {
  /**
   * @param config The configuration object for the MetaspacePreTokenizer.
   */
  constructor(config) {
    super();
    this.replacement = config.replacement ?? "\u2581";
    this.str_rep = config.str_rep || this.replacement;
    this.prepend_scheme = config.prepend_scheme ?? "always";
    this.split = config.split ?? true;
  }
  /** The character to replace spaces with. Setting it also resets `str_rep`. */
  get replacement() {
    return this._replacement;
  }
  set replacement(value) {
    if (typeof value !== "string" || !/^\P{Surrogate}$/u.test(value)) {
      throw new Error(
        `Metaspace replacement must be a single character, got ${JSON.stringify(value)}`
      );
    }
    this._replacement = value;
    this.str_rep = value;
  }
  /**
   * This method takes a string, replaces spaces with the replacement character,
   * adds a prefix space if requested, and returns a new list of tokens.
   * @param text The text to pre-tokenize.
   * @param options The options for the pre-tokenization.
   * @returns A new list of pre-tokenized tokens.
   */
  pre_tokenize_text(text, options) {
    const { section_index = void 0 } = options ?? {};
    let normalized = text.replaceAll(" ", this.str_rep);
    if (
      // We add a prefix space if:
      //  (1) The normalized token does not already start with the replacement character.
      !normalized.startsWith(this.replacement) && // and (2) either:
      //  (a) prepend_scheme is 'always'
      //  (b) prepend_scheme is 'first' and this is the first section
      (this.prepend_scheme === "always" || this.prepend_scheme === "first" && section_index === 0)
    ) {
      normalized = this.str_rep + normalized;
    }
    if (!this.split) {
      return [normalized];
    }
    const words = [];
    let start = 0;
    for (let i = normalized.indexOf(this.replacement, 1); i !== -1; i = normalized.indexOf(this.replacement, i + this.replacement.length)) {
      words.push(normalized.slice(start, i));
      start = i;
    }
    words.push(normalized.slice(start));
    return words;
  }
};
var Metaspace_default2 = Metaspace2;

// src/core/preTokenizer/Split.ts
var Split = class extends PreTokenizer_default {
  /**
   * @param config The configuration options for the pre-tokenizer.
   */
  constructor(config) {
    super();
    this.config = config;
    this.pattern = create_pattern(config.pattern ?? {});
  }
  /**
   * Tokenizes text by splitting it using the given pattern.
   * @param text The text to tokenize.
   * @returns An array of tokens.
   */
  pre_tokenize_text(text) {
    if (this.pattern === null) {
      return [];
    }
    const { behavior, invert } = this.config;
    const remove = behavior?.toLowerCase() === "removed";
    if (this.pattern.source === "(?:)") {
      return remove && invert ? [] : Array.from(text);
    }
    if (remove && invert) {
      const matches2 = text.match(this.pattern) ?? [];
      return matches2.includes("") ? matches2.filter(Boolean) : matches2;
    }
    const matches = text.matchAll(this.pattern);
    const tokens = [];
    let start = 0;
    let previous_end = 0;
    function cut(end) {
      if (end > start) tokens.push(text.slice(start, end));
      start = end;
    }
    if (behavior === "MergedWithNext" || behavior === "MergedWithPrevious") {
      const cut_before = behavior === "MergedWithNext" ? !invert : invert;
      for (const match of matches) {
        const end = match.index + match[0].length;
        if (end !== previous_end) cut(cut_before ? match.index : end);
        previous_end = end;
      }
    } else if (behavior === "Contiguous") {
      for (const match of matches) {
        if (match.index > previous_end) {
          cut(previous_end);
          cut(match.index);
        }
        previous_end = match.index + match[0].length;
      }
      cut(previous_end);
    } else {
      for (const match of matches) {
        cut(match.index);
        if (!remove && match[0]) tokens.push(match[0]);
        start = match.index + match[0].length;
      }
    }
    cut(text.length);
    return tokens;
  }
};
var Split_default = Split;

// src/core/preTokenizer/Punctuation.ts
function punctuation_pattern(behavior) {
  const mark = `[${PUNCTUATION_REGEX}]`;
  const run = `[^${PUNCTUATION_REGEX}]+`;
  switch (behavior) {
    case "Removed":
      return run;
    case "MergedWithPrevious":
      return `${run}${mark}?|${mark}`;
    case "MergedWithNext":
      return `${mark}?${run}|${mark}`;
    case "Contiguous":
      return `${run}|${mark}+`;
    default:
      return `${run}|${mark}`;
  }
}
var Punctuation = class extends PreTokenizer_default {
  /**
   * @param config The configuration options for the pre-tokenizer.
   */
  constructor(config) {
    super();
    this.config = config;
    this.pattern = new RegExp(punctuation_pattern(config?.behavior), "gu");
  }
  /**
   * Tokenizes text by splitting it using the given pattern.
   * @param text The text to tokenize.
   * @returns An array of tokens.
   */
  pre_tokenize_text(text) {
    return text.match(this.pattern) || [];
  }
};
var Punctuation_default = Punctuation;

// src/core/preTokenizer/Digits.ts
var Digits = class extends PreTokenizer_default {
  /**
   * @param config The configuration options for the pre-tokenizer.
   */
  constructor(config) {
    super();
    this.config = config;
    this.pattern = config.individual_digits ? /\P{N}+|\p{N}/gu : /\P{N}+|\p{N}+/gu;
  }
  /**
   * Tokenizes text by splitting it using the given pattern.
   * @param text The text to tokenize.
   * @returns An array of tokens.
   */
  pre_tokenize_text(text) {
    return text.match(this.pattern) || [];
  }
};
var Digits_default = Digits;

// src/core/preTokenizer/BertPreTokenizer.ts
var BertPreTokenizer = class extends PreTokenizer_default {
  constructor() {
    super(...arguments);
    this.pattern = new RegExp(
      `[^\\p{White_Space}${PUNCTUATION_REGEX}]+|[${PUNCTUATION_REGEX}]`,
      "gu"
    );
  }
  /**
   * Tokenizes a single text using the BERT pre-tokenization scheme.
   *
   * @param text The text to tokenize.
   * @param options Additional options for the pre-tokenization logic.
   * @returns An array of tokens.
   */
  pre_tokenize_text(text, options) {
    return text.match(this.pattern) || [];
  }
};
var BertPreTokenizer_default = BertPreTokenizer;

// src/core/preTokenizer/Replace.ts
var Replace3 = class extends PreTokenizer_default {
  /**
   * @param config The configuration options for the pre-tokenizer.
   */
  constructor(config) {
    super();
    this.config = config;
    this.pattern = create_pattern(this.config.pattern ?? {});
    this.content = this.config.content ?? "";
  }
  /**
   * Pre-tokenizes the input text by replacing certain characters.
   * @param text The text to be pre-tokenized.
   * @returns An array of tokens produced by replacing certain characters.
   */
  pre_tokenize_text(text) {
    if (this.pattern === null) {
      return [text];
    }
    return [text.replaceAll(this.pattern, this.config.content ?? "")];
  }
};
var Replace_default3 = Replace3;

// src/core/preTokenizer/Sequence.ts
var Sequence2 = class extends PreTokenizer_default {
  /**
   * Creates an instance of PreTokenizerSequence.
   * @param config The configuration object for the pre-tokenizer sequence.
   */
  constructor(config) {
    super();
    this.tokenizers = (config.pretokenizers ?? []).map(
      (x) => create_pre_tokenizer_default(x)
    );
  }
  /**
   * Applies each pre-tokenizer in the sequence to the input text in turn.
   * @param text The text to pre-tokenize.
   * @param options Additional options for the pre-tokenization logic.
   * @returns The pre-tokenized text.
   */
  pre_tokenize_text(text, options) {
    return this.tokenizers.reduce(
      (pre_tokenized_text, tokenizer) => {
        return tokenizer ? tokenizer.pre_tokenize(pre_tokenized_text, options) : pre_tokenized_text;
      },
      [text]
    );
  }
};
var Sequence_default2 = Sequence2;

// src/core/preTokenizer/WhitespaceSplit.ts
var WhitespaceSplit = class extends PreTokenizer_default {
  /**
   * Pre-tokenizes the input text by splitting it on whitespace characters.
   * @param text The text to be pre-tokenized.
   * @returns An array of tokens produced by splitting the input text on whitespace.
   */
  pre_tokenize_text(text) {
    return whitespace_split(text);
  }
};
var WhitespaceSplit_default = WhitespaceSplit;

// src/core/preTokenizer/FixedLength.ts
var FixedLength = class extends PreTokenizer_default {
  /**
   * @param config The configuration options for the pre-tokenizer.
   */
  constructor(config) {
    super();
    this.config = config;
    this._length = config.length;
  }
  /**
   * Pre-tokenizes the input text by splitting it into fixed-length tokens.
   * @param text The text to be pre-tokenized.
   * @returns An array of tokens produced by splitting the input text into fixed-length tokens.
   */
  pre_tokenize_text(text) {
    const tokens = [];
    for (let i = 0; i < text.length; i += this._length) {
      tokens.push(text.slice(i, i + this._length));
    }
    return tokens;
  }
};
var FixedLength_default = FixedLength;

// src/core/preTokenizer/create_pre_tokenizer.ts
function create_pre_tokenizer(config) {
  if (config === null) return null;
  switch (config.type) {
    case "BertPreTokenizer":
      return new BertPreTokenizer_default();
    case "Sequence":
      return new Sequence_default2(config);
    case "Whitespace":
      return new Whitespace_default();
    case "WhitespaceSplit":
      return new WhitespaceSplit_default();
    case "Metaspace":
      return new Metaspace_default2(config);
    case "ByteLevel":
      return new ByteLevel_default2(config);
    case "Split":
      return new Split_default(config);
    case "Punctuation":
      return new Punctuation_default(config);
    case "Digits":
      return new Digits_default(config);
    case "Replace":
      return new Replace_default3(config);
    case "FixedLength":
      return new FixedLength_default(config);
    default:
      throw new Error(`Unknown PreTokenizer type: ${config.type}`);
  }
}
var create_pre_tokenizer_default = create_pre_tokenizer;

// src/core/TokenizerModel.ts
var TokenizerModel = class extends Callable_default {
  constructor(config) {
    super();
    this.config = config;
    this.fuse_unk = "fuse_unk" in config && (config.fuse_unk ?? false);
    this.vocab = [];
    this.tokens_to_ids = /* @__PURE__ */ new Map();
    this.unk_token_id = void 0;
    this.unk_token = void 0;
    this.end_of_word_suffix = void 0;
  }
  /**
   * Internal function to call the TokenizerModel instance.
   * @param tokens The tokens to encode.
   * @returns The encoded tokens.
   */
  _call(tokens) {
    const encoded = this.encode(tokens);
    return this.fuse_unk ? fuse_unknown_tokens(this, encoded) : encoded;
  }
};
var TokenizerModel_default = TokenizerModel;
function load_vocab(model, vocab, unk_token) {
  const tokens = Object.keys(vocab);
  model.vocab = new Array(tokens.length);
  for (const token of tokens) {
    const id = vocab[token];
    model.tokens_to_ids.set(token, id);
    model.vocab[id] = token;
  }
  model.unk_token = unk_token;
  model.unk_token_id = model.tokens_to_ids.get(unk_token);
}
var original_ids = /* @__PURE__ */ new WeakMap();
var byte_vocabs = /* @__PURE__ */ new WeakMap();
function register_added_token(model, token, id) {
  const vocab = model.tokens_to_ids;
  let original = original_ids.get(vocab);
  if (!original) {
    original = /* @__PURE__ */ new Map();
    original_ids.set(vocab, original);
  }
  if (!original.has(token)) {
    original.set(token, vocab.get(token));
  }
  vocab.set(token, id);
  model.vocab[id] = token;
}
function model_token_id(model, token) {
  const vocab = model.tokens_to_ids;
  const original = original_ids.get(vocab);
  return original?.has(token) ? original.get(token) : vocab.get(token);
}
function model_vocab({ vocab, tokens_to_ids }, with_added_tokens) {
  let copy = /* @__PURE__ */ new Map();
  if (vocab.length === tokens_to_ids.size) {
    vocab.forEach((token, id) => copy.set(token, id));
  }
  if (copy.size !== tokens_to_ids.size) copy = new Map(tokens_to_ids);
  if (with_added_tokens) return copy;
  for (const [token, id] of original_ids.get(tokens_to_ids) ?? []) {
    if (id === void 0) copy.delete(token);
    else copy.set(token, id);
  }
  return copy;
}
function model_byte_tokens(model) {
  let bytes = byte_vocabs.get(model);
  if (!bytes) {
    const vocab = model.tokens_to_ids;
    bytes = model_byte_vocab(
      original_ids.has(vocab) ? { has: (token) => model_token_id(model, token) !== void 0 } : vocab
    );
    byte_vocabs.set(model, bytes);
  }
  return bytes;
}
function fuse_unknown_tokens(model, encoded) {
  const fused = [];
  let previous_unknown = false;
  for (const token of encoded) {
    const id = model_token_id(model, token) ?? model.unk_token_id;
    const unknown = id === model.unk_token_id;
    if (unknown && previous_unknown) {
      const last = fused.length - 1;
      if (model_token_id(model, fused[last]) !== model.unk_token_id) {
        fused[last] += token;
      }
    } else {
      fused.push(token);
    }
    previous_unknown = unknown;
  }
  return fused;
}

// src/core/tokenizerModelImplementations/WordPiece.ts
var WordPieceTokenizer = class extends TokenizerModel_default {
  constructor({ vocab, ...config }) {
    super(config);
    load_vocab(this, vocab, config.unk_token);
    this.max_input_chars_per_word = config.max_input_chars_per_word ?? 100;
  }
  /**
   * Encodes an array of tokens using WordPiece encoding.
   * @param tokens The tokens to encode.
   * @returns An array of encoded tokens.
   */
  encode(tokens) {
    const output_tokens = [];
    for (const token of tokens) {
      const chars = [...token];
      if (chars.length > this.max_input_chars_per_word) {
        output_tokens.push(this.unk_token);
        continue;
      }
      let is_unknown = false;
      let start = 0;
      const sub_tokens = [];
      while (start < chars.length) {
        let end = chars.length;
        let current_substring = null;
        while (start < end) {
          let substr = chars.slice(start, end).join("");
          if (start > 0) {
            substr = this.config.continuing_subword_prefix + substr;
          }
          if (model_token_id(this, substr) !== void 0) {
            current_substring = substr;
            break;
          }
          --end;
        }
        if (current_substring === null) {
          is_unknown = true;
          break;
        }
        sub_tokens.push(current_substring);
        start = end;
      }
      if (is_unknown) {
        output_tokens.push(this.unk_token);
      } else {
        output_tokens.push(...sub_tokens);
      }
    }
    return output_tokens;
  }
};
var WordPiece_default2 = WordPieceTokenizer;

// src/utils/data-structures/CharTrie.ts
var CODE_POINT_SHIFT = 2 ** 21;
var INITIAL_CAPACITY = 1024;
var CharTrieNode = class _CharTrieNode {
  /**
   * Create a new CharTrieNode.
   * @param is_leaf Whether the node is a leaf node or not.
   * @param children A map containing the node's children, where the key is a character and the value is a `CharTrieNode`.
   */
  constructor(is_leaf, children) {
    this.is_leaf = is_leaf;
    this.children = children;
  }
  /**
   * Returns a new `CharTrieNode` instance with default values.
   * @returns A new `CharTrieNode` instance with `is_leaf` set to `false` and an empty `children` map.
   */
  static default() {
    return new _CharTrieNode(false, /* @__PURE__ */ new Map());
  }
};
var single_code_point = (ch) => {
  if (typeof ch !== "string") return void 0;
  const code_point = ch.codePointAt(0);
  if (code_point === void 0) return void 0;
  return ch.length === (code_point > 65535 ? 2 : 1) ? code_point : void 0;
};
function* search_tree(node, chars, start, prefix) {
  if (node === void 0) return;
  for (let i = start; i < chars.length; ++i) {
    const ch = chars[i];
    prefix += ch;
    node = node.children.get(ch);
    if (node === void 0) return;
    if (node.is_leaf) {
      yield prefix;
    }
  }
}
var CharTrie = class {
  constructor() {
    Object.defineProperties(this, {
      state: {
        // Writable, though nothing reassigns it, so that `Object.isFrozen` stays false for a
        // trie that is only sealed: assigning `root` must keep working there.
        writable: true,
        value: {
          flat: {
            edges: /* @__PURE__ */ new Map(),
            leaf: new Uint8Array(INITIAL_CAPACITY),
            size: 1
          },
          tree: void 0
        }
      },
      root: {
        configurable: true,
        enumerable: true,
        get: () => this.read_root(),
        set: (node) => this.assign_root(node)
      }
    });
  }
  /**
   * Moves this instance onto the object tree, if it is not there yet.
   * @returns The root of the object tree.
   */
  read_root() {
    const state = this.state;
    const flat = state.flat;
    if (flat !== void 0) {
      const nodes = build_nodes(flat);
      state.tree = nodes[0];
      state.flat = void 0;
      flat.built = nodes;
      flat.edges = /* @__PURE__ */ new Map();
      flat.leaf = new Uint8Array(0);
    }
    return state.tree;
  }
  /**
   * Replaces the object tree, moving this instance onto it.
   * @param node The new root.
   */
  assign_root(node) {
    if (Object.isFrozen(this)) {
      throw new TypeError(
        "Cannot assign to read only property 'root' of a frozen CharTrie"
      );
    }
    const state = this.state;
    state.tree = node;
    state.flat = void 0;
  }
  /**
   * Adds one or more `texts` to the trie.
   * @param texts The strings to add to the trie.
   */
  extend(texts) {
    for (const text of texts) {
      this.push(text);
    }
  }
  /**
   * Adds text to the trie.
   * @param text The string to add to the trie.
   */
  push(text) {
    const flat = this.state?.flat;
    if (flat === void 0) {
      let node2 = this.root;
      for (const ch of text) {
        let child = node2.children.get(ch);
        if (child === void 0) {
          child = CharTrieNode.default();
          node2.children.set(ch, child);
        }
        node2 = child;
      }
      node2.is_leaf = true;
      return;
    }
    let node = 0;
    for (const ch of text) {
      const key = node * CODE_POINT_SHIFT + ch.codePointAt(0);
      let child = flat.edges.get(key);
      if (child === void 0) {
        child = flat.size++;
        reserve(flat, child);
        flat.edges.set(key, child);
      }
      node = child;
    }
    reserve(flat, node);
    flat.leaf[node] = 1;
  }
  /**
   * Searches the trie for stored strings that match `chars` starting at `start`.
   * @param chars The input characters to search.
   * @param start The index to start searching from.
   * @yields Each stored string that is a prefix of `chars` starting at `start`.
   */
  *common_prefix_search(chars, start = 0) {
    const flat = this.state?.flat;
    if (flat === void 0) {
      yield* search_tree(this.root, chars, start, "");
      return;
    }
    let node = 0;
    let prefix = "";
    for (let i = start; i < chars.length; ++i) {
      const ch = chars[i];
      const built = flat.built;
      if (built !== void 0) {
        prefix += ch;
        const child2 = built[node].children.get(ch);
        if (child2 === void 0) return;
        if (child2.is_leaf) yield prefix;
        yield* search_tree(child2, chars, i + 1, prefix);
        return;
      }
      const code_point = single_code_point(ch);
      if (code_point === void 0) return;
      prefix += ch;
      const child = flat.edges.get(node * CODE_POINT_SHIFT + code_point);
      if (child === void 0) return;
      node = child;
      if (flat.leaf[node]) {
        yield prefix;
      }
    }
  }
};
function build_nodes(flat) {
  const nodes = new Array(flat.size);
  for (let i = 0; i < flat.size; ++i) {
    nodes[i] = new CharTrieNode(flat.leaf[i] === 1, /* @__PURE__ */ new Map());
  }
  for (const [key, child] of flat.edges) {
    const parent = Math.floor(key / CODE_POINT_SHIFT);
    const ch = String.fromCodePoint(key - parent * CODE_POINT_SHIFT);
    nodes[parent].children.set(ch, nodes[child]);
  }
  return nodes;
}
function reserve(flat, node) {
  if (node < flat.leaf.length) return;
  const grown = new Uint8Array(Math.max(node + 1, flat.leaf.length * 2));
  grown.set(flat.leaf);
  flat.leaf = grown;
}
var CharTrie_default = CharTrie;

// src/utils/data-structures/TokenLattice.ts
var TokenLatticeNode = class _TokenLatticeNode {
  constructor(token_id, node_id, pos, length, score) {
    this.token_id = token_id;
    this.node_id = node_id;
    this.pos = pos;
    this.length = length;
    this.score = score;
    this.prev = null;
    this.backtrace_score = 0;
  }
  clone() {
    const n = new _TokenLatticeNode(
      this.token_id,
      this.node_id,
      this.pos,
      this.length,
      this.score
    );
    n.prev = this.prev;
    n.backtrace_score = this.backtrace_score;
    return n;
  }
};
var TokenLattice = class {
  constructor(sentence, bos_token_id, eos_token_id) {
    this.chars = Array.from(sentence);
    this.len = this.chars.length;
    this.bos_token_id = bos_token_id;
    this.eos_token_id = eos_token_id;
    const bos = new TokenLatticeNode(bos_token_id ?? 0, 0, 0, 0, 0);
    const eos = new TokenLatticeNode(eos_token_id ?? 0, 1, this.len, 0, 0);
    this.nodes = [bos.clone(), eos.clone()];
    this.begin_nodes = [];
    this.end_nodes = [];
    for (let i = 0; i <= this.len; ++i) {
      this.begin_nodes.push([]);
      this.end_nodes.push([]);
    }
    this.begin_nodes[this.len].push(eos);
    this.end_nodes[0].push(bos);
  }
  /** Insert a candidate spanning [pos, pos + length). */
  insert(pos, length, score, token_id) {
    const node_id = this.nodes.length;
    const node = new TokenLatticeNode(token_id, node_id, pos, length, score);
    this.begin_nodes[pos].push(node);
    this.end_nodes[pos + length].push(node);
    this.nodes.push(node);
  }
  /** Return the highest-scoring path, retaining the first candidate on ties. */
  viterbi() {
    for (let pos = 0; pos <= this.len; ++pos) {
      const incoming = this.end_nodes[pos];
      const outgoing = this.begin_nodes[pos];
      if (!incoming.length || !outgoing.length) return [];
      let best = incoming[0];
      for (let i = 1; i < incoming.length; ++i) {
        if (incoming[i].backtrace_score > best.backtrace_score) {
          best = incoming[i];
        }
      }
      for (const node2 of outgoing) {
        node2.prev = best.clone();
        node2.backtrace_score = best.backtrace_score + node2.score;
      }
    }
    const results = [];
    let node = this.begin_nodes[this.len][0].prev;
    while (node?.prev) {
      results.push(node.clone());
      node = node.prev;
    }
    return results.reverse();
  }
  /** Get the original text covered by a node. */
  piece(node) {
    if (node.length === 1) return this.chars[node.pos];
    return this.chars.slice(node.pos, node.pos + node.length).join("");
  }
  /** Returns the pieces on the most likely path. */
  tokens() {
    return this.viterbi().map((node) => this.piece(node));
  }
  /** Returns the token IDs on the most likely path. */
  token_ids() {
    return this.viterbi().map((node) => node.token_id);
  }
};
var TokenLattice_default = TokenLattice;

// src/utils/maths.ts
function min(arr) {
  if (arr.length === 0) throw new Error("Array must not be empty");
  let min_value = arr[0];
  let index_of_min = 0;
  for (let i = 1; i < arr.length; ++i) {
    if (arr[i] < min_value) {
      min_value = arr[i];
      index_of_min = i;
    }
  }
  return [min_value, index_of_min];
}

// src/core/tokenizerModelImplementations/Unigram.ts
function read_score(score) {
  if (Number.isSafeInteger(score) || !Number.isFinite(score)) return score;
  const text = String(score);
  const e = text.indexOf("e");
  let decimal = e < 0 ? text : text.slice(0, e);
  const exponent = e < 0 ? 0 : Number(text.slice(e + 1));
  const point = decimal.indexOf(".");
  let scale = (point < 0 ? 0 : decimal.length - point - 1) - exponent;
  let digits = Number(decimal.replace(".", ""));
  while (Math.abs(digits) >= 2 ** 64) {
    decimal = decimal.slice(0, -1);
    digits = Number(decimal);
    --scale;
  }
  if (scale < 0) return digits * Number(`1e${-scale}`);
  if (scale <= 22) return digits / 10 ** scale;
  if (scale <= 308) return digits / Number(`1e${scale}`);
  return digits / 1e308 / Number(`1e${scale - 308}`);
}
function visit_candidates(model, chars, visit) {
  const { scores, trie } = model;
  for (let pos = 0; pos < chars.length; ++pos) {
    let has_single = false;
    for (const token of trie.common_prefix_search(chars, pos)) {
      const id = model_token_id(model, token);
      visit(pos, token, id, scores[id]);
      if (token === chars[pos]) has_single = true;
    }
    if (!has_single) {
      visit(pos, chars[pos], model.unk_token_id, model.unk_score);
    }
  }
}
function best_path(model, text) {
  const populate = model.populate_nodes;
  if (populate !== builtin_populate_nodes) {
    const lattice = new TokenLattice_default(
      text,
      model.bos_token_id,
      model.eos_token_id
    );
    Reflect.apply(populate, model, [lattice]);
    return lattice.viterbi().map((node) => ({ text: lattice.piece(node), id: node.token_id }));
  }
  const chars = Array.from(text);
  const best = new Array(chars.length + 1);
  visit_candidates(model, chars, (pos, token, id, score) => {
    const end = pos + len(token);
    const prev = best[pos];
    const total = (prev?.score ?? 0) + score;
    const current = best[end];
    if (!current || total > current.score) {
      best[end] = { text: token, id, score: total, prev };
    }
  });
  const path = [];
  for (let node = best[chars.length]; node; node = node.prev) {
    path.push(node);
  }
  return path.reverse();
}
var Unigram = class _Unigram extends TokenizerModel_default {
  constructor({ vocab, ...config }, eos_token) {
    super(config);
    const vocab_size = vocab.length;
    this.vocab = new Array(vocab_size);
    this.scores = new Array(vocab_size);
    for (let i = 0; i < vocab_size; ++i) {
      const [token, score] = vocab[i];
      this.vocab[i] = token;
      this.scores[i] = read_score(score);
      this.tokens_to_ids.set(token, i);
    }
    this.unk_token_id = config.unk_id ?? void 0;
    this.unk_token = this.vocab[this.unk_token_id];
    this.bos_token = " ";
    this.bos_token_id = this.tokens_to_ids.get(this.bos_token);
    this.eos_token = eos_token;
    this.eos_token_id = this.tokens_to_ids.get(this.eos_token);
    this.min_score = min(this.scores)[0];
    this.unk_score = this.min_score - 10;
    this.trie = new CharTrie_default();
    this.trie.extend(this.vocab);
    this.fuse_unk = true;
    this.byte_fallback = config.byte_fallback ?? false;
    if (this.byte_fallback) {
      model_byte_tokens(this);
    }
  }
  /** Populate the full lattice for callers that inspect or customize it. */
  populate_nodes(lattice) {
    visit_candidates(this, lattice.chars, (pos, token, id, score) => {
      lattice.insert(pos, len(token), score, id);
    });
  }
  /** Segment one normalized pre-token, fusing unknown pieces before byte fallback. */
  tokenize(normalized) {
    const tokens = [];
    const byte_vocab = this.byte_fallback ? model_byte_tokens(this) : void 0;
    const nodes = best_path(this, normalized);
    for (let i = 0; i < nodes.length; ) {
      const node = nodes[i++];
      if (node.id !== this.unk_token_id) {
        tokens.push(node.text);
        continue;
      }
      if (this.unk_token_id === void 0) {
        throw new Error("Encountered an unknown token but `unk_id` is missing");
      }
      let unknown = node.text;
      while (this.fuse_unk && i < nodes.length && nodes[i].id === this.unk_token_id) {
        unknown += nodes[i++].text;
      }
      const byte_tokens = byte_vocab && model_token_id(this, unknown) === void 0 ? byte_fallback_tokens(unknown, byte_vocab) : null;
      if (byte_tokens) {
        for (const byte of byte_tokens) tokens.push(byte);
      } else {
        tokens.push(unknown);
      }
    }
    return tokens;
  }
  _call(tokens) {
    if (this.encode !== _Unigram.prototype.encode) return super._call(tokens);
    if (this.fuse_unk && this.tokenize !== _Unigram.prototype.tokenize) {
      return tokens.flatMap(
        (token) => fuse_unknown_tokens(this, this.tokenize(token))
      );
    }
    return this.encode(tokens);
  }
  /** Encode each pre-token independently to preserve unknown-token boundaries. */
  encode(tokens) {
    const pieces = [];
    for (const token of tokens) {
      for (const piece of this.tokenize(token)) pieces.push(piece);
    }
    return pieces;
  }
};
var builtin_populate_nodes = Unigram.prototype.populate_nodes;
var Unigram_default = Unigram;

// src/utils/data-structures/PriorityQueue.ts
var PriorityQueue = class {
  /**
   * Create a new PriorityQueue.
   * @param comparator Comparator function to determine priority. Defaults to a MaxHeap.
   * @param max_size Maximum size of the queue. Defaults to Infinity.
   */
  constructor(comparator = (a, b) => a > b, max_size = Infinity) {
    this._heap = [];
    this._comparator = comparator;
    this._max_size = max_size;
  }
  /**
   * The size of the queue
   */
  get size() {
    return this._heap.length;
  }
  /**
   * Check if the queue is empty.
   * @returns `true` if the queue is empty, `false` otherwise.
   */
  is_empty() {
    return this.size === 0;
  }
  /**
   * Return the element with the highest priority in the queue.
   * @returns The highest priority element in the queue.
   */
  peek() {
    return this._heap[0];
  }
  /**
   * Add one or more elements to the queue.
   * @param values The values to push into the queue.
   * @returns The new size of the queue.
   */
  push(...values) {
    return this.extend(values);
  }
  /**
   * Add multiple elements to the queue.
   * @param values The values to push into the queue.
   * @returns The new size of the queue.
   */
  extend(values) {
    for (const value of values) {
      if (this.size < this._max_size) {
        this._heap.push(value);
        this._sift_up();
      } else {
        const smallest = this._smallest();
        if (this._comparator(value, this._heap[smallest])) {
          this._heap[smallest] = value;
          this._sift_up_from(smallest);
        }
      }
    }
    return this.size;
  }
  /**
   * Remove and return the element with the highest priority in the queue.
   * @returns The element with the highest priority in the queue.
   */
  pop() {
    const popped_value = this.peek();
    const bottom = this.size - 1;
    if (bottom > 0) {
      this._swap(0, bottom);
    }
    this._heap.pop();
    this._sift_down();
    return popped_value;
  }
  /**
   * Replace the element with the highest priority in the queue with a new value.
   * @param value The new value.
   * @returns The replaced value.
   */
  replace(value) {
    const replaced_value = this.peek();
    this._heap[0] = value;
    this._sift_down();
    return replaced_value;
  }
  /**
   * Compute the index for the parent of the node at index `i`.
   * @param i The index of the node to get the parent of.
   * @returns The index of the parent node.
   * @private
   */
  _parent(i) {
    return (i + 1 >>> 1) - 1;
  }
  /**
   * Compute the index for the left child of the node at index `i`.
   * @param i The index of the node to get the left child of.
   * @returns The index of the left child.
   * @private
   */
  _left(i) {
    return (i << 1) + 1;
  }
  /**
   * Compute the index for the right child of the node at index `i`.
   * @param i The index of the node to get the right child of.
   * @returns The index of the right child.
   * @private
   */
  _right(i) {
    return i + 1 << 1;
  }
  /**
   * Check if the element at index `i` is greater than the element at index `j`.
   * @param i The index of the first element to compare.
   * @param j The index of the second element to compare.
   * @returns `true` if the element at index `i` is greater than the element at index `j`, `false` otherwise.
   * @private
   */
  _greater(i, j) {
    return this._comparator(this._heap[i], this._heap[j]);
  }
  /**
   * Swap the elements at indices `i` and `j`.
   * @param i The index of the first element to swap.
   * @param j The index of the second element to swap.
   * @private
   */
  _swap(i, j) {
    const temp = this._heap[i];
    this._heap[i] = this._heap[j];
    this._heap[j] = temp;
  }
  /**
   * Maintain the heap property by updating positions in the heap,
   * starting at the last element and moving up the heap.
   * @private
   */
  _sift_up() {
    this._sift_up_from(this.size - 1);
  }
  /**
   * Helper function to sift up from a given node.
   * @param node The index of the node to start sifting up from.
   */
  _sift_up_from(node) {
    while (node > 0 && this._greater(node, this._parent(node))) {
      this._swap(node, this._parent(node));
      node = this._parent(node);
    }
  }
  /**
   * Maintain the heap property by updating positions in the heap,
   * starting at the first element and moving down the heap.
   * @private
   */
  _sift_down() {
    let node = 0;
    while (this._left(node) < this.size && this._greater(this._left(node), node) || this._right(node) < this.size && this._greater(this._right(node), node)) {
      const max_child = this._right(node) < this.size && this._greater(this._right(node), this._left(node)) ? this._right(node) : this._left(node);
      this._swap(node, max_child);
      node = max_child;
    }
  }
  /**
   * Get the index of the smallest element in the heap. Since we use an array-based heap,
   * the index can be computed without needing to traverse the heap.
   * @private
   */
  _smallest() {
    return 2 ** Math.floor(Math.log2(this.size)) - 1;
  }
};
var PriorityQueue_default = PriorityQueue;

// src/utils/data-structures/LRUCache.ts
var LRUCache = class {
  /**
   * Creates an LRUCache instance.
   * @param capacity The maximum number of items the cache can hold.
   */
  constructor(capacity) {
    this.capacity = capacity;
    this.cache = /* @__PURE__ */ new Map();
  }
  /**
   * Retrieves the value associated with the given key and marks the key as recently used.
   * @param key The key to retrieve.
   * @returns The value associated with the key, or undefined if the key does not exist.
   */
  get(key) {
    if (!this.cache.has(key)) return void 0;
    const value = this.cache.get(key);
    this.cache.delete(key);
    this.cache.set(key, value);
    return value;
  }
  /**
   * Inserts or updates the key-value pair in the cache.
   * If the key already exists, it is updated and marked as recently used.
   * If the cache exceeds its capacity, the least recently used item is evicted.
   * @param key The key to add or update.
   * @param value The value to associate with the key.
   */
  put(key, value) {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    }
    this.cache.set(key, value);
    if (this.cache.size > this.capacity) {
      this.cache.delete(this.cache.keys().next().value);
    }
  }
  /**
   * Clears the cache.
   */
  clear() {
    this.cache.clear();
  }
};
var LRUCache_default = LRUCache;

// src/core/tokenizerModelImplementations/BPE.ts
var BPE = class _BPE extends TokenizerModel_default {
  constructor({ vocab, merges, ...config }) {
    super(config);
    /** Encoding uses the last rank of each pair, independently of edits to merges. */
    this.bpe_ranks = /* @__PURE__ */ new Map();
    load_vocab(this, vocab, config.unk_token);
    const keys = merges.map((merge, rank) => {
      const key = merge_key(merge, rank);
      this.bpe_ranks.set(key, rank);
      return key;
    });
    Object.defineProperty(this, "merges", lazy_merges(keys));
    this.end_of_word_suffix = config.end_of_word_suffix;
    this.continuing_subword_suffix = config.continuing_subword_suffix ?? null;
    this.byte_fallback = config.byte_fallback ?? false;
    if (this.byte_fallback) {
      this.text_encoder = new TextEncoder();
      model_byte_tokens(this);
    }
    this.ignore_merges = config.ignore_merges ?? false;
    this.max_length_to_cache = 256;
    this.cache_capacity = 1e4;
    this.cache = new LRUCache_default(this.cache_capacity);
  }
  /**
   * Clears the cache.
   */
  clear_cache() {
    this.cache.clear();
  }
  // Only the built-in encoder handles fusing itself.
  _call(tokens) {
    if (this.encode !== _BPE.prototype.encode) return super._call(tokens);
    return this.encode(tokens);
  }
  /**
   * Apply Byte-Pair-Encoding (BPE) to a given token. Efficient heap-based priority
   * queue implementation adapted from https://github.com/belladoreai/llama-tokenizer-js.
   * @param token The token to encode.
   * @returns The BPE encoded tokens.
   */
  bpe(token) {
    if (token.length === 0) {
      return [];
    }
    const cached = this.cache.get(token);
    if (cached !== void 0) {
      return cached;
    }
    const characters = Array.from(token);
    if (this.end_of_word_suffix) {
      characters[characters.length - 1] += this.end_of_word_suffix;
    }
    const word = this.continuing_subword_suffix ? characters : resolve_symbols(this, characters);
    let result = [];
    if (word.length > 1) {
      const queue = new PriorityQueue_default((a, b) => a.score < b.score);
      let starting_node = {
        token: word[0],
        bias: 0,
        prev: null,
        next: null
      };
      let previous_node = starting_node;
      for (let i = 1; i < word.length; ++i) {
        const current_node = {
          bias: i / word.length,
          // Add fractional component to break ties
          token: word[i],
          prev: previous_node,
          next: null
        };
        previous_node.next = current_node;
        this.add_node(queue, previous_node);
        previous_node = current_node;
      }
      while (!queue.is_empty()) {
        const node = queue.pop();
        if (node.deleted || !node.next || node.next.deleted) continue;
        node.deleted = true;
        node.next.deleted = true;
        if (node.prev) {
          const new_previous_node = { ...node.prev };
          node.prev.deleted = true;
          node.prev = new_previous_node;
          if (new_previous_node.prev) {
            new_previous_node.prev.next = new_previous_node;
          } else {
            starting_node = new_previous_node;
          }
        }
        const merged = {
          token: node.token + node.next.token,
          bias: node.bias,
          prev: node.prev,
          next: node.next.next
        };
        if (merged.prev) {
          merged.prev.next = merged;
          this.add_node(queue, merged.prev);
        } else {
          starting_node = merged;
        }
        if (merged.next) {
          merged.next.prev = merged;
          this.add_node(queue, merged);
        }
      }
      for (let current_node = starting_node; current_node !== null; current_node = current_node.next) {
        result.push(current_node.token);
      }
    } else {
      result = word;
    }
    if (this.continuing_subword_suffix) {
      for (let i = 0; i < result.length - 1; ++i) {
        result[i] += this.continuing_subword_suffix;
      }
    }
    if (word === characters && token.length < this.max_length_to_cache) {
      this.cache.put(token, result);
    }
    return result;
  }
  /**
   * Helper function to add a node to the priority queue.
   * @param queue
   * @param node
   */
  add_node(queue, node) {
    const rank = this.bpe_ranks.get(
      JSON.stringify([node.token, node.next.token])
    );
    if (rank !== void 0) {
      node.score = rank + node.bias;
      queue.push(node);
    }
  }
  /**
   * Encodes the input sequence of tokens using the BPE algorithm and returns the resulting subword tokens.
   * @param tokens The input sequence of tokens to encode.
   * @returns The resulting subword tokens after applying the BPE algorithm to the input sequence of tokens.
   */
  encode(tokens) {
    const output_tokens = [];
    const resolve_after_merge = this.continuing_subword_suffix || this.bpe !== _BPE.prototype.bpe;
    for (const token of tokens) {
      if (this.ignore_merges && model_token_id(this, token) !== void 0) {
        output_tokens.push(token);
        continue;
      }
      const pieces = this.bpe(token);
      const symbols = resolve_after_merge ? resolve_symbols(this, pieces) : pieces;
      for (const symbol of symbols) {
        output_tokens.push(symbol);
      }
    }
    return output_tokens;
  }
};
function merge_key(merge, rank) {
  const pair = typeof merge === "string" ? merge.split(" ", 3) : merge;
  if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== "string" || typeof pair[1] !== "string") {
    throw new Error(`Invalid BPE merge at rank ${rank}: expected two tokens`);
  }
  return JSON.stringify(pair);
}
function lazy_merges(keys) {
  let pairs;
  return {
    configurable: true,
    enumerable: true,
    get() {
      if (keys) {
        pairs = keys.map((key) => JSON.parse(key));
        keys = void 0;
      }
      return pairs;
    },
    set(value) {
      if (Object.isFrozen(this)) {
        throw new TypeError("Cannot assign to read only property 'merges'");
      }
      pairs = value;
      keys = void 0;
    }
  };
}
function resolve_symbols(model, pieces) {
  let symbols;
  let pending_unk = false;
  for (let i = 0; i < pieces.length; ++i) {
    const piece = pieces[i];
    if (model_token_id(model, piece) !== void 0) {
      if (!symbols) continue;
      if (pending_unk) {
        symbols.push(model.unk_token);
        pending_unk = false;
      }
      symbols.push(piece);
      continue;
    }
    symbols ??= pieces.slice(0, i);
    const bytes = model.byte_fallback ? byte_fallback_tokens(
      piece,
      model_byte_tokens(model),
      model.text_encoder
    ) : null;
    if (bytes) {
      symbols.push(...bytes);
    } else if (model.unk_token != null) {
      if (pending_unk && !model.fuse_unk) symbols.push(model.unk_token);
      pending_unk = true;
    }
  }
  if (pending_unk) symbols.push(model.unk_token);
  return symbols ?? pieces;
}
var BPE_default = BPE;

// src/core/tokenizerModelImplementations/Legacy.ts
var Legacy = class extends TokenizerModel_default {
  constructor({ vocab, ...config }, {
    target_lang,
    bos_token,
    eos_token,
    pad_token,
    unk_token
  }) {
    super(config);
    const tokens = target_lang ? vocab[target_lang] : vocab;
    load_vocab(this, tokens, unk_token);
    this.bos_token = bos_token;
    this.bos_token_id = this.tokens_to_ids.get(bos_token);
    this.eos_token = eos_token;
    this.eos_token_id = this.tokens_to_ids.get(eos_token);
    this.pad_token = pad_token;
    this.pad_token_id = this.tokens_to_ids.get(pad_token);
  }
  encode(tokens) {
    return tokens;
  }
};
var Legacy_default = Legacy;

// src/core/tokenizerModelImplementations/create_tokenizer_model.ts
function create_tokenizer_model(model, config) {
  const { type, vocab } = model;
  if (!vocab) throw new Error(`Unknown TokenizerModel type: ${type}`);
  const untyped = type == null;
  if (untyped && "merges" in model && Array.isArray(model.merges) || type === "BPE") {
    return new BPE_default(model);
  }
  if (untyped && "continuing_subword_prefix" in model || type === "WordPiece") {
    return new WordPiece_default2(model);
  }
  if (type === "Unigram" || untyped && Array.isArray(vocab)) {
    return new Unigram_default(model, config.eos_token);
  }
  return new Legacy_default(model, config);
}
var create_tokenizer_model_default = create_tokenizer_model;

// src/core/PostProcessor.ts
var PostProcessor = class extends Callable_default {
  /**
   * @param config The configuration for the post-processor.
   */
  constructor(config) {
    super();
    this.config = config;
  }
  /**
   * Alias for {@link PostProcessor#post_process}.
   * @param tokens The text or array of texts to post-process.
   * @param args Additional arguments required by the post-processing logic.
   * @returns The post-processed tokens.
   */
  _call(tokens, ...args) {
    return this.post_process(tokens, ...args);
  }
};
function string_options(add_special_tokens, return_token_type_ids, receiver) {
  return {
    add_special_tokens,
    return_token_type_ids,
    with_ids: false,
    special: (text) => text,
    custom: (processor, input, nested) => Reflect.apply(
      nested ? processor.post_process : processor,
      nested ? processor : receiver,
      [input.tokens, input.tokens_pair, add_special_tokens]
    )
  };
}
var template = Symbol("template");
var stages = Symbol("stages");
var BuiltinPostProcessor = class extends PostProcessor {
  post_process(tokens, tokens_pair = null, add_special_tokens = true, context) {
    if (!context) {
      const options2 = string_options(add_special_tokens, true);
      return apply_builtin(this, { tokens, tokens_pair }, options2);
    }
    const { ids, ids_pair } = context;
    const processors = this[stages]?.();
    if (!this[template] && !processors?.length) {
      return { tokens, tokens_pair, ids, ids_pair };
    }
    const resolve_id = (text) => context.resolve_id(text);
    if (processors?.every(is_identity)) {
      return {
        tokens,
        tokens_pair,
        ids: aligned_ids(tokens, ids) ?? tokens.map(resolve_id),
        ids_pair: tokens_pair ? aligned_ids(tokens_pair, ids_pair) ?? tokens_pair.map(resolve_id) : void 0
      };
    }
    const options = new EncodingOptions(add_special_tokens, resolve_id);
    if (!tokens_pair || aligned_ids(tokens_pair, ids_pair)) {
      const input = options.from_output({ tokens, tokens_pair, ids, ids_pair });
      return to_output(apply_builtin(this, input, options));
    }
    const first = options.attach(tokens, ids);
    if (!processors) {
      return to_output(
        apply_template(this, first, () => options.attach(tokens_pair), options)
      );
    }
    const result = options.custom(
      processors[0],
      { tokens: first },
      true,
      tokens_pair.slice()
    );
    return to_output(apply_sequence(processors, result, options, 1));
  }
};
function apply_template(processor, first, second, options) {
  const tokens = [];
  const token_type_ids = options.return_token_type_ids ? [] : void 0;
  function pair() {
    if (typeof second === "function") second = second();
    return second;
  }
  const output = {
    pair: second != null,
    with_ids: options.with_ids,
    sequence(id, type_id) {
      for (const token of id === "A" ? first : pair()) {
        tokens.push(token);
        token_type_ids?.push(type_id);
      }
    }
  };
  if (options.add_special_tokens) {
    output.special = (type_id, text, id) => {
      tokens.push(options.special(text, id));
      token_type_ids?.push(type_id);
    };
  }
  processor[template](output);
  return { tokens, token_type_ids };
}
function is_builtin(processor) {
  return processor instanceof BuiltinPostProcessor && processor.post_process === BuiltinPostProcessor.prototype.post_process;
}
function is_builtin_callable(processor) {
  return processor._call === PostProcessor.prototype._call && is_builtin(processor);
}
function is_identity(stage) {
  return is_builtin(stage) && !stage[template] && (stage[stages]?.().every(is_identity) ?? true);
}
function apply_sequence(processors, input, options, start = 0) {
  for (let i = start; i < processors.length; ++i) {
    const stage = processors[i];
    input = is_builtin(stage) ? apply_builtin(stage, input, options) : options.custom(stage, input, true);
  }
  return input;
}
function apply_builtin(processor, input, options) {
  const { tokens, tokens_pair } = input;
  if (processor[template]) {
    return apply_template(processor, tokens, tokens_pair, options);
  }
  if (tokens_pair === void 0 || !options.with_ids) {
    const types = options.return_token_type_ids && input.token_type_ids;
    input = { tokens, tokens_pair: tokens_pair ?? null };
    if (types) input.token_type_ids = types;
  }
  const processors = processor[stages]?.();
  return processors ? apply_sequence(processors, input, options) : input;
}
function process_encoding(processor, configured, input, options) {
  if (processor === configured && is_builtin_callable(processor)) {
    return apply_builtin(processor, input, options);
  }
  return options.custom(processor, input, false);
}
function count_special_tokens(processor, configured, pair) {
  if (processor !== configured || !is_builtin_callable(processor)) return;
  let count = 0;
  function visit(stage) {
    if (!is_builtin(stage)) return false;
    const processors = stage[stages]?.();
    if (processors) return processors.every(visit);
    if (!stage[template]) return true;
    const previous = count;
    count = 0;
    stage[template]({
      pair,
      with_ids: false,
      sequence(id) {
        if (id === "A") count += previous;
      },
      special() {
        ++count;
      }
    });
    pair = false;
    return true;
  }
  return visit(processor) ? count : void 0;
}
function to_output(input) {
  const output = {
    tokens: input.tokens.map((token) => token.text),
    ids: input.tokens.map((token) => token.id)
  };
  if (input.tokens_pair != null) {
    output.tokens_pair = input.tokens_pair.map((token) => token.text);
    output.ids_pair = input.tokens_pair.map((token) => token.id);
  } else if (input.tokens_pair === null) {
    output.tokens_pair = null;
  }
  if (input.token_type_ids) output.token_type_ids = input.token_type_ids;
  return output;
}
function aligned_ids(tokens, ids) {
  return Array.isArray(ids) && ids.length === tokens.length ? ids : void 0;
}
var EncodingOptions = class {
  constructor(add_special_tokens, resolve_id, return_token_type_ids = true) {
    this.add_special_tokens = add_special_tokens;
    this.resolve_id = resolve_id;
    this.return_token_type_ids = return_token_type_ids;
    this.with_ids = true;
  }
  special(text, id) {
    return { text, id: id ?? this.resolve_id(text) };
  }
  attach(texts, ids) {
    const valid = aligned_ids(texts, ids);
    return texts.map((text, i) => this.special(text, valid?.[i]));
  }
  type_ids(tokens, output) {
    if (this.return_token_type_ids) {
      return aligned_ids(tokens, output.token_type_ids);
    }
  }
  from_output(output) {
    const { tokens, tokens_pair, ids, ids_pair } = output;
    return {
      tokens: this.attach(tokens, ids),
      tokens_pair: tokens_pair && this.attach(tokens_pair, ids_pair),
      token_type_ids: this.type_ids(tokens, output)
    };
  }
  custom(processor, input, nested, second = input.tokens_pair && input.tokens_pair.map((token) => token.text)) {
    const process = nested ? processor.post_process.bind(processor) : processor;
    const first = input.tokens.map((token) => token.text);
    if (processor.accepts_token_ids || (nested ? is_builtin(processor) : is_builtin_callable(processor))) {
      const output2 = process(first, second, this.add_special_tokens, {
        ids: input.tokens.map((token) => token.id),
        ids_pair: input.tokens_pair?.map((token) => token.id),
        resolve_id: this.resolve_id
      });
      return this.from_output(output2);
    }
    const output = process(first, second, this.add_special_tokens);
    const { tokens, tokens_pair } = output;
    const restore = (texts, original) => {
      if (original?.length === texts.length && original.every((token, i) => token.text === texts[i])) {
        return original;
      }
      return texts.map((text) => this.special(text));
    };
    return {
      tokens: restore(
        tokens,
        tokens === second ? input.tokens_pair : input.tokens
      ),
      tokens_pair: tokens_pair && restore(
        tokens_pair,
        tokens_pair === first ? input.tokens : input.tokens_pair
      ),
      token_type_ids: this.type_ids(tokens, output)
    };
  }
};
var PostProcessor_default = PostProcessor;

// src/core/postProcessor/TemplateProcessing.ts
var TemplateProcessing = class extends BuiltinPostProcessor {
  /** @internal */
  [template](output) {
    const items = output.pair ? this.config.pair : this.config.single;
    for (const item of items) {
      if ("SpecialToken" in item) {
        if (!output.special) continue;
        const { id, type_id = 0 } = item.SpecialToken;
        const definition = this.config.special_tokens?.[id] ?? item.SpecialToken;
        const pieces = definition.tokens ?? [id];
        const ids = output.with_ids ? definition.ids : void 0;
        for (let i = 0; i < pieces.length; ++i) {
          output.special(type_id, pieces[i], ids?.[i]);
        }
      } else if ("Sequence" in item) {
        const { id, type_id = 0 } = item.Sequence;
        if (id === "A" || id === "B") output.sequence(id, type_id);
      }
    }
  }
};
var TemplateProcessing_default = TemplateProcessing;

// src/core/postProcessor/ByteLevel.ts
var ByteLevel3 = class extends BuiltinPostProcessor {
};
var ByteLevel_default3 = ByteLevel3;

// src/core/postProcessor/BertProcessing.ts
function write_bert_template(output, cls, sep, variant) {
  function special(type_id, token) {
    output.special?.(type_id, token[0], output.with_ids ? token[1] : void 0);
  }
  special(0, cls);
  output.sequence("A", 0);
  special(0, sep);
  if (output.pair) {
    const roberta = variant === "RobertaProcessing";
    if (roberta) special(0, sep);
    const type_id = roberta ? 0 : 1;
    output.sequence("B", type_id);
    special(type_id, sep);
  }
}
var BertProcessing = class extends BuiltinPostProcessor {
  /**
   * @param config The configuration for the post-processor.
   * @param config.cls The special tokens to add to the beginning of the input.
   * @param config.sep The special tokens to add to the end of the input.
   */
  constructor(config) {
    super(config);
    this.sep = config.sep;
    this.cls = config.cls;
  }
  /** @internal */
  [template](output) {
    write_bert_template(output, this.cls, this.sep, "BertProcessing");
  }
};
var BertProcessing_default = BertProcessing;

// src/core/postProcessor/RobertaProcessing.ts
var RobertaProcessing = class extends BuiltinPostProcessor {
  /**
   * @param config The configuration for the post-processor.
   * @param config.cls The special tokens to add to the beginning of the input.
   * @param config.sep The special tokens to add to the end of the input.
   */
  constructor(config) {
    super(config);
    this.sep = config.sep;
    this.cls = config.cls;
  }
  /** @internal */
  [template](output) {
    write_bert_template(output, this.cls, this.sep, "RobertaProcessing");
  }
};
var RobertaProcessing_default = RobertaProcessing;

// src/core/postProcessor/Sequence.ts
var Sequence3 = class extends BuiltinPostProcessor {
  constructor(config) {
    super(config);
    this.processors = (config.processors ?? []).map(
      (x) => create_post_processor_default(x)
    );
  }
  /** @internal */
  [stages]() {
    return this.processors;
  }
};
var Sequence_default3 = Sequence3;

// src/core/postProcessor/create_post_processor.ts
function create_post_processor(config) {
  if (config === null) return null;
  switch (config.type) {
    case "TemplateProcessing":
      return new TemplateProcessing_default(config);
    case "ByteLevel":
      return new ByteLevel_default3(config);
    case "BertProcessing":
      return new BertProcessing_default(config);
    case "RobertaProcessing":
      return new RobertaProcessing_default(config);
    case "Sequence":
      return new Sequence_default3(config);
    default:
      throw new Error(`Unknown PostProcessor type: ${config.type}`);
  }
}
var create_post_processor_default = create_post_processor;

// src/core/decoder/BPE.ts
var BPE2 = class extends Decoder_default {
  constructor(config) {
    super(config);
    this.suffix = config.suffix ?? "";
  }
  decode_chain(tokens) {
    return tokens.map((token, i) => {
      return token.replaceAll(this.suffix, i === tokens.length - 1 ? "" : " ");
    });
  }
};
var BPE_default2 = BPE2;

// src/core/decoder/CTC.ts
var CTC = class extends Decoder_default {
  constructor(config) {
    super(config);
    this.pad_token = config.pad_token ?? "<pad>";
    this.word_delimiter_token = config.word_delimiter_token ?? "|";
    this.cleanup = config.cleanup ?? true;
  }
  convert_tokens_to_string(tokens) {
    return decode_ctc(this, tokens).join("");
  }
  decode_chain(tokens) {
    const convert = this.convert_tokens_to_string;
    return convert === builtin_converter ? decode_ctc(this, tokens) : [Reflect.apply(convert, this, [tokens])];
  }
};
var builtin_converter = CTC.prototype.convert_tokens_to_string;
function decode_ctc(decoder, tokens) {
  const { pad_token, word_delimiter_token, cleanup } = decoder;
  const delimiter = word_delimiter_token === "" ? /(?:)/gu : word_delimiter_token;
  const result = [];
  for (let i = 0; i < tokens.length; ++i) {
    if (i > 0 && tokens[i] === tokens[i - 1]) continue;
    let token = tokens[i].replaceAll(pad_token, "");
    if (cleanup) token = clean_up_wordpiece(token).replaceAll(delimiter, " ");
    if (token) result.push(token);
  }
  return result;
}
var CTC_default = CTC;

// src/core/decoder/Sequence.ts
var Sequence4 = class extends Decoder_default {
  /**
   * Creates a new instance of DecoderSequence.
   * @param config The configuration object.
   */
  constructor(config) {
    super(config);
    this.decoders = (config.decoders ?? []).map((x) => create_decoder_default(x));
  }
  decode_chain(tokens) {
    return this.decoders.reduce((toks, decoder) => {
      return decoder.decode_chain(toks);
    }, tokens);
  }
};
var Sequence_default4 = Sequence4;

// src/core/decoder/ByteFallback.ts
var ByteFallback = class extends Decoder_default {
  constructor(config) {
    super(config);
    this.text_decoder = new TextDecoder("utf-8", {
      fatal: true,
      // eslint-disable-next-line @typescript-eslint/naming-convention
      ignoreBOM: true
    });
  }
  decode_chain(tokens) {
    const new_tokens = [];
    let bytes = [];
    const flush_bytes = () => {
      if (bytes.length === 0) return;
      try {
        new_tokens.push(this.text_decoder.decode(Uint8Array.from(bytes)));
      } catch {
        for (let i = 0; i < bytes.length; ++i) {
          new_tokens.push("\uFFFD");
        }
      }
      bytes = [];
    };
    for (const token of tokens) {
      const byte = /^<0x[+0-9A-Fa-f][0-9A-Fa-f]>$/.test(token) ? parseInt(token.slice(3, 5), 16) : NaN;
      if (isNaN(byte)) {
        flush_bytes();
        new_tokens.push(token);
      } else {
        bytes.push(byte);
      }
    }
    flush_bytes();
    return new_tokens;
  }
};
var ByteFallback_default = ByteFallback;

// src/core/decoder/create_decoder.ts
function create_decoder(config) {
  if (config === null) return null;
  switch (config.type) {
    case "ByteLevel":
      return new ByteLevel_default(config);
    case "WordPiece":
      return new WordPiece_default(config);
    case "Metaspace":
      return new Metaspace_default(config);
    case "BPEDecoder":
      return new BPE_default2(config);
    case "CTC":
      return new CTC_default(config);
    case "Sequence":
      return new Sequence_default4(config);
    case "Replace":
      return new Replace_default(config);
    case "Fuse":
      return new Fuse_default(config);
    case "Strip":
      return new Strip_default(config);
    case "ByteFallback":
      return new ByteFallback_default(config);
    default:
      throw new Error(`Unknown Decoder type: ${config.type}`);
  }
}
var create_decoder_default = create_decoder;

// src/core/Tokenizer.ts
var Tokenizer = class _Tokenizer {
  constructor(tokenizer, config) {
    this.splitter_unnormalized = new DictionarySplitter_default();
    this.splitter_normalized = new DictionarySplitter_default();
    const tokenizer_error = validate_object(tokenizer, "Tokenizer", [
      "model",
      "decoder",
      "post_processor",
      "pre_tokenizer",
      "normalizer"
    ]);
    if (tokenizer_error) {
      throw new Error(tokenizer_error);
    }
    const config_error = validate_object(config, "Config");
    if (config_error) {
      throw new Error(config_error);
    }
    const json = tokenizer;
    this.config = config;
    this.normalizer = create_normalizer_default(json.normalizer);
    this.pre_tokenizer = create_pre_tokenizer_default(json.pre_tokenizer);
    this.model = create_tokenizer_model_default(json.model, this.config);
    this.configured_post_processor = create_post_processor_default(json.post_processor);
    this.post_processor = this.configured_post_processor;
    this.decoder = create_decoder_default(json.decoder);
    this.all_special_ids = [];
    this.added_tokens = [];
    this.added_tokens_map = /* @__PURE__ */ new Map();
    const additional_special_tokens = this.config.additional_special_tokens ?? [];
    const registered_specials = additional_special_tokens.length ? /* @__PURE__ */ new Set() : void 0;
    for (const added_token of json.added_tokens) {
      const token = new AddedToken_default(added_token);
      this.added_tokens.push(token);
      register_added_token(this.model, token.content, token.id);
      if (token.special) {
        this.all_special_ids.push(token.id);
        registered_specials?.add(token.content);
      }
      if (!token.normalized) {
        this.splitter_unnormalized.add(token.content, token);
        this.added_tokens_map.set(token.content, token);
        continue;
      }
      const text = this.normalizer?.(token.content) ?? token.content;
      const match = this.splitter_normalized.add(text, token);
      if (text !== token.content && !this.added_tokens_map.has(token.content)) {
        this.added_tokens_map.set(token.content, token);
      }
      if (match && this.added_tokens_map.get(text)?.normalized !== false) {
        this.added_tokens_map.set(text, match);
      }
    }
    this.config_only_special_tokens = additional_special_tokens.filter(
      (token) => !registered_specials?.has(token)
    );
    if (this.decoder) {
      this.decoder.added_tokens = this.added_tokens;
      this.decoder.end_of_word_suffix = this.model.end_of_word_suffix;
    }
    this.remove_space = this.config.remove_space === true && !this.normalizer && !this.pre_tokenizer;
    this.clean_up_tokenization_spaces = this.config.clean_up_tokenization_spaces ?? true;
    this.do_lowercase_and_remove_accent = this.config.do_lowercase_and_remove_accent ?? false;
  }
  // Implementation
  encode(text, {
    text_pair = null,
    add_special_tokens = true,
    return_token_type_ids = null,
    truncation = false,
    max_length = null
  } = {}) {
    switch (truncation) {
      case true:
        truncation = "longest_first";
        break;
      case false:
      case "longest_first":
      case "only_first":
      case "only_second":
        break;
      default:
        throw new Error(
          '`truncation` must be a boolean, "longest_first", "only_first", or "only_second".'
        );
    }
    const occurrence = (text2, added) => ({
      text: text2,
      id: added ? added.id : model_token_id(this.model, text2) ?? this.model.unk_token_id
    });
    let first = this.encode_text(text, occurrence);
    let second = this.encode_text(text_pair, occurrence);
    if (truncation) {
      [first, second] = this.truncate(
        first,
        second,
        truncation,
        max_length,
        add_special_tokens
      );
    }
    const { tokens, tokens_pair, token_type_ids } = this.post_process(
      first,
      second,
      add_special_tokens,
      return_token_type_ids
    );
    const all = tokens_pair == null ? tokens : tokens.concat(tokens_pair);
    const result = {
      ids: all.map((token) => token.id),
      tokens: all.map((token) => token.text),
      attention_mask: new Array(all.length).fill(1)
    };
    if (return_token_type_ids) {
      result.token_type_ids = tokens_pair == null && token_type_ids ? token_type_ids : new Array(all.length).fill(0, 0, tokens.length).fill(1, tokens.length);
    }
    return result;
  }
  decode_tokens(ids, skip_special_tokens = false) {
    const tokens = [];
    for (const id of ids) {
      let token_id = Number(id);
      let token = this.model.vocab[token_id];
      if (token == null) {
        token = this.model.unk_token;
        if (token == null) continue;
        token_id = this.model.unk_token_id ?? this.model.tokens_to_ids.get(token);
      }
      if (skip_special_tokens && (this.all_special_ids.includes(token_id) || this.config_only_special_tokens.includes(token))) {
        continue;
      }
      tokens.push(token);
    }
    return tokens;
  }
  decode(token_ids, options = {}) {
    if (!Array.isArray(token_ids) || token_ids.length === 0 || !is_integral_number(token_ids[0])) {
      throw Error("token_ids must be a non-empty array of integers.");
    }
    const tokens = this.decode_tokens(token_ids, options.skip_special_tokens);
    let decoded = this.decoder ? this.decoder(tokens) : tokens.join(" ");
    const suffix = this.decoder?.end_of_word_suffix;
    if (suffix) decoded = decoded.replaceAll(suffix, " ");
    const strip_ctc = this.decoder instanceof CTC_default && (this.config.tokenizer_class === "Wav2Vec2CTCTokenizer" || this.config.tokenizer_class === "Wav2Vec2Tokenizer");
    if (strip_ctc || suffix && options.skip_special_tokens) {
      decoded = decoded.slice(...python_strip_bounds(decoded));
    }
    if (options.clean_up_tokenization_spaces ?? this.clean_up_tokenization_spaces) {
      decoded = clean_up_tokenization(decoded);
    }
    return decoded;
  }
  /**
   * Decode token IDs incrementally, or return null if decode() is overridden
   * or the decoder is unsupported.
   * Each step returns only text that future IDs cannot change. Concatenate the
   * steps and finish() to get the same text as decode() with these options.
   * @see https://github.com/huggingface/tokenizers/blob/1fcc90c8c029d32da4349496961976b03a6e063b/tokenizers/tk-encode/src/tokenizer/pipeline/mod.rs#L989-L1067
   */
  decode_stream({
    skip_special_tokens = false,
    clean_up_tokenization_spaces
  } = {}) {
    if (this.decode !== _Tokenizer.prototype.decode) return null;
    return create_decode_stream(
      this.decoder,
      (ids) => this.decode_tokens(ids, skip_special_tokens),
      clean_up_tokenization_spaces ?? this.clean_up_tokenization_spaces,
      skip_special_tokens
    );
  }
  /**
   * Converts a string into a sequence of tokens.
   * @param text The sequence to be encoded.
   * @param options An optional object containing the following properties:
   * @returns The list of tokens.
   */
  tokenize(text, { text_pair = null, add_special_tokens = false } = {}) {
    const as_text = (text2) => text2;
    const input = {
      tokens: this.encode_text(text, as_text),
      tokens_pair: this.encode_text(text_pair, as_text)
    };
    const processor = this.post_processor;
    const { tokens, tokens_pair } = processor ? process_encoding(
      processor,
      this.configured_post_processor,
      input,
      string_options(add_special_tokens, false, this)
    ) : input;
    return tokens_pair == null ? tokens : tokens.concat(tokens_pair);
  }
  apply_legacy_cleanup(text) {
    if (this.remove_space) {
      text = collapse_python_whitespace(text);
    }
    return this.do_lowercase_and_remove_accent ? lowercase_and_remove_accents(text) : text;
  }
  encode_text(text, make_token) {
    if (text === null) return null;
    const raw = this.splitter_unnormalized.split(text);
    const sections = raw.flatMap((section) => {
      if (typeof section !== "string") return section;
      const normalized = this.normalizer ? this.normalizer(this.apply_legacy_cleanup(section)) : section;
      return this.splitter_normalized.split(normalized);
    });
    const tokens = [];
    for (let i = 0; i < sections.length; ++i) {
      const section = sections[i];
      if (typeof section !== "string") {
        tokens.push(make_token(section.text, section.token));
        continue;
      }
      const piece = this.normalizer ? section : this.apply_legacy_cleanup(section);
      if (!piece) continue;
      const inputs = this.pre_tokenizer ? this.pre_tokenizer(piece, { section_index: i }) : [piece];
      for (const text2 of this.model(inputs)) {
        tokens.push(make_token(text2));
      }
    }
    return tokens;
  }
  post_process(first, second, add_special_tokens, return_token_type_ids = false) {
    const processor = this.post_processor;
    const input = { tokens: first, tokens_pair: second };
    if (!processor) return input;
    return process_encoding(
      processor,
      this.configured_post_processor,
      input,
      new EncodingOptions(
        add_special_tokens,
        (token) => this.added_tokens_map.get(token)?.id ?? this.model.tokens_to_ids.get(token) ?? this.model.unk_token_id,
        return_token_type_ids
      )
    );
  }
  /**
   * Truncates the sequences before the post-processor adds its special tokens,
   * reserving room for them. Ported from `truncate_pair` in Rust `tokenizers`
   * (tokenizers/tk-encode/src/utils/truncation.rs), so the ids match the
   * Python library's. Truncation is from the right.
   */
  truncate(tokens1, tokens2, strategy, max_length, add_special_tokens) {
    if (!is_integral_number(max_length) || max_length < 0) {
      throw new Error(
        "`max_length` must be a non-negative integer when `truncation` is set."
      );
    }
    const processor = this.post_processor;
    let num_added = 0;
    if (add_special_tokens && processor) {
      const pair = tokens2 !== null;
      num_added = count_special_tokens(
        processor,
        this.configured_post_processor,
        pair
      );
      if (num_added === void 0) {
        const empty = this.post_process([], pair ? [] : null, true);
        num_added = empty.tokens.length + (empty.tokens_pair?.length ?? 0);
      }
    }
    const budget = Math.max(0, max_length - num_added);
    if (budget === 0) {
      return [[], tokens2 === null ? null : []];
    }
    const length = tokens1.length + (tokens2?.length ?? 0);
    if (length <= budget) {
      return [tokens1, tokens2];
    }
    const num_removed = length - budget;
    if (strategy === "longest_first") {
      if (tokens2 === null) {
        return [tokens1.slice(0, tokens1.length - num_removed), null];
      }
      let n1 = Math.min(tokens1.length, tokens2.length);
      let n2 = n1 > budget ? n1 : Math.max(n1, budget - n1);
      if (n1 + n2 > budget) {
        n1 = Math.floor(budget / 2);
        n2 = n1 + budget % 2;
      }
      if (tokens1.length > tokens2.length) {
        [n1, n2] = [n2, n1];
      }
      return [tokens1.slice(0, n1), tokens2.slice(0, n2)];
    }
    if (strategy === "only_second" && tokens2 === null) {
      throw new Error("Truncation error: second sequence not provided.");
    }
    const target = strategy === "only_first" ? tokens1 : tokens2;
    if (target.length <= num_removed) {
      throw new Error(
        "Truncation error: sequence to truncate is too short to respect `max_length`."
      );
    }
    const truncated = target.slice(0, target.length - num_removed);
    return strategy === "only_first" ? [truncated, tokens2] : [tokens1, truncated];
  }
  /**
   * Converts a token string to its corresponding token ID.
   * @param token The token string to convert.
   * @returns The token ID, or undefined if the token is not in the vocabulary.
   */
  token_to_id(token) {
    return this.model.tokens_to_ids.get(token);
  }
  /**
   * Converts a token ID to its corresponding token string.
   * @param id The token ID to convert.
   * @returns The token string, or undefined if the ID is not in the vocabulary.
   */
  id_to_token(id) {
    return this.model.vocab[id];
  }
  /**
   * Returns a mapping of token IDs to AddedToken objects for all added tokens.
   * @returns A Map where keys are token IDs and values are AddedToken objects.
   */
  get_added_tokens_decoder() {
    const decoder = /* @__PURE__ */ new Map();
    for (const token of this.added_tokens) {
      decoder.set(token.id, token);
    }
    return decoder;
  }
  /**
   * Return a copy of the vocabulary. Pass false to get the model's original
   * IDs, including tokens that also appear in the added vocabulary.
   */
  get_vocab(with_added_tokens = true) {
    return model_vocab(this.model, with_added_tokens);
  }
};
var Tokenizer_default = Tokenizer;
export {
  AddedToken_default as AddedToken,
  BPE_default as BPE,
  BPE_default2 as BPEDecoder,
  BertNormalizer_default as BertNormalizer,
  BertPreTokenizer_default as BertPreTokenizer,
  BertProcessing_default as BertProcessingPostProcessor,
  ByteFallback_default as ByteFallbackDecoder,
  ByteLevel_default as ByteLevelDecoder,
  ByteLevel_default3 as ByteLevelPostProcessor,
  ByteLevel_default2 as ByteLevelPreTokenizer,
  CTC_default as CTCDecoder,
  Decoder_default as Decoder,
  Digits_default as DigitsPreTokenizer,
  FixedLength_default as FixedLengthPreTokenizer,
  Fuse_default as FuseDecoder,
  Lowercase_default as LowercaseNormalizer,
  Metaspace_default as MetaspaceDecoder,
  Metaspace_default2 as MetaspacePreTokenizer,
  TokenizerModel_default as Model,
  NFC_default as NFCNormalizer,
  NFD_default as NFDNormalizer,
  NFKC_default as NFKCNormalizer,
  NFKD_default as NFKDNormalizer,
  Normalizer_default as Normalizer,
  PostProcessor_default as PostProcessor,
  PreTokenizer_default as PreTokenizer,
  Precompiled_default as PrecompiledNormalizer,
  Prepend_default as PrependNormalizer,
  Punctuation_default as PunctuationPreTokenizer,
  Replace_default as ReplaceDecoder,
  Replace_default2 as ReplaceNormalizer,
  Replace_default3 as ReplacePreTokenizer,
  RobertaProcessing_default as RobertaProcessingPostProcessor,
  Sequence_default4 as SequenceDecoder,
  Sequence_default as SequenceNormalizer,
  Sequence_default3 as SequencePostProcessor,
  Sequence_default2 as SequencePreTokenizer,
  Split_default as SplitPreTokenizer,
  StripAccents_default as StripAccentsNormalizer,
  Strip_default as StripDecoder,
  Strip_default2 as StripNormalizer,
  TemplateProcessing_default as TemplateProcessingPostProcessor,
  Tokenizer_default as Tokenizer,
  Unigram_default as Unigram,
  Whitespace_default as WhitespacePreTokenizer,
  WhitespaceSplit_default as WhitespaceSplitPreTokenizer,
  WordPiece_default2 as WordPiece,
  WordPiece_default as WordPieceDecoder
};
