import fs from 'node:fs';

// Single-pass IBAN checksum validator.
// Per line: strip spaces, uppercase, then valid iff length 15..34,
// shape CCdd + alphanumerics, and rearranged mod-97 == 1.
// No regex, no BigInt: mod is folded incrementally while scanning.

function processText(s) {
  const out = [];
  const n = s.length;

  // Per-line state.
  let len = 0;        // stripped length
  let raw = 0;        // raw chars seen on this line (for trailing-newline logic)
  let mod = 0;        // running mod-97 over chars from position 4 onward
  let bad = false;    // shape violation
  let cc0 = 0, cc1 = 0; // char codes of first two chars if letters, else 0
  // First four chars, deferred to the end of the mod computation.
  // v = numeric value (digit 0-9, letter 10-35), m = multiplier (10 or 100).
  let f0v = 0, f0m = 10, f1v = 0, f1m = 10, f2v = 0, f2m = 10, f3v = 0, f3m = 10;

  function emit() {
    let valid = false;
    if (!bad && len >= 15 && len <= 34) {
      let m = mod;
      m = (m * f0m + f0v) % 97;
      m = (m * f1m + f1v) % 97;
      m = (m * f2m + f2v) % 97;
      m = (m * f3m + f3v) % 97;
      valid = m === 1;
    }
    if (cc0 !== 0 && cc1 !== 0) {
      out.push(String.fromCharCode(cc0, cc1), valid ? ' VALID\n' : ' INVALID\n');
    } else {
      out.push(valid ? 'XX VALID\n' : 'XX INVALID\n');
    }
    len = 0; raw = 0; mod = 0; bad = false; cc0 = 0; cc1 = 0;
  }

  for (let i = 0; i < n; i++) {
    const c = s.charCodeAt(i);

    if (c === 10) { // '\n' ends a line (even an empty one)
      emit();
      continue;
    }
    raw++;
    if (c === 32 || c === 13) continue; // space / CR: stripped

    // Classify: digit, letter (folded to uppercase), or other.
    let v, mult, isLetter;
    if (c >= 48 && c <= 57) {          // 0-9
      v = c - 48; mult = 10; isLetter = false;
    } else if (c >= 65 && c <= 90) {   // A-Z
      v = c - 55; mult = 100; isLetter = true;
    } else if (c >= 97 && c <= 122) {  // a-z -> A-Z
      v = c - 87; mult = 100; isLetter = true;
    } else {
      bad = true;
      len++;
      continue;
    }

    const pos = len++;
    if (pos < 2) {
      if (!isLetter) bad = true;
      else if (pos === 0) cc0 = v + 55;
      else cc1 = v + 55;
      if (pos === 0) { f0v = v; f0m = mult; } else { f1v = v; f1m = mult; }
    } else if (pos < 4) {
      if (isLetter) bad = true;
      if (pos === 2) { f2v = v; f2m = mult; } else { f3v = v; f3m = mult; }
    } else if (len <= 34) {
      mod = (mod * mult + v) % 97;
    }
    // Beyond 34 chars the line is already invalid by length; just keep
    // counting so the next newline resyncs cleanly.
  }

  // Final line without a trailing newline counts only if it had raw chars.
  if (raw > 0) emit();

  return out.join('');
}

let inputs = null;
try {
  const names = fs.readdirSync('/input').filter((name) => name.endsWith('.in'));
  if (names.length > 0) inputs = names.sort();
} catch {
  inputs = null;
}

// latin1 keeps a 1:1 byte-to-char mapping: IBANs are ASCII, and any
// non-ASCII byte lands above 'z' and is rejected, with no UTF-8 decode cost.
if (inputs !== null) {
  fs.mkdirSync('/output', { recursive: true });
  for (const name of inputs) {
    const text = fs.readFileSync('/input/' + name, 'latin1');
    fs.writeFileSync('/output/' + name.slice(0, -3) + '.out', processText(text));
  }
} else {
  const text = fs.readFileSync(0, 'latin1');
  process.stdout.write(processText(text));
}
