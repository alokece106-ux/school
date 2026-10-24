// ============================================
// JPID PUBLIC SCHOOL — Quick Maths Question Engine
// ============================================
// Generates class-appropriate math questions
// with multiple-choice answers in both English
// and Hindi (natural Devanagari text with
// standard English numerals 0–9).
// Pure client-side — no backend required.
// ============================================

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface LocalizedText {
  en: string;
  hi: string;
}

export interface MathQuestionOption {
  value: number;
  text: LocalizedText;
}

export interface MathQuestion {
  id: number;
  prompt: LocalizedText;
  options: MathQuestionOption[];
  correctAnswer: number;
  text: string; // backwards compatibility
}

// ---------- Helpers ----------

/** Returns a random integer in [min, max] inclusive */
function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Shuffles an array in place (Fisher-Yates) */
function shuffle<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Generate 3 unique distractors near the correct answer */
function generateDistractors(correct: number): number[] {
  const distractors = new Set<number>();
  const spread = Math.max(5, Math.abs(Math.round(correct * 0.25)));

  let attempts = 0;
  while (distractors.size < 3 && attempts < 50) {
    const offset = randInt(1, spread) * (Math.random() > 0.5 ? 1 : -1);
    const d = correct + offset;
    if (d !== correct && !distractors.has(d)) {
      distractors.add(d);
    }
    attempts++;
  }

  // Fallback if we couldn't generate enough unique distractors
  let fallback = correct + 1;
  while (distractors.size < 3) {
    if (fallback !== correct && !distractors.has(fallback)) {
      distractors.add(fallback);
    }
    fallback++;
  }

  return [...distractors];
}

/** Build a dual-localized question object with shuffled options using standard English numerals (0-9) */
function makeQuestion(
  id: number,
  promptEn: string,
  promptHi: string,
  answer: number,
  customDistractors?: number[]
): MathQuestion {
  const distractors = customDistractors ?? generateDistractors(answer);
  const rawValues = shuffle([answer, ...distractors]);
  const options: MathQuestionOption[] = rawValues.map((val) => ({
    value: val,
    text: {
      en: String(val),
      hi: String(val),
    },
  }));

  return {
    id,
    prompt: {
      en: promptEn,
      hi: promptHi,
    },
    options,
    correctAnswer: answer,
    text: promptEn,
  };
}

// ---------- Question Generators by Class Range ----------

/** Classes 1–2: Simple single-digit addition & subtraction */
function generatePrimary1(difficulty: Difficulty): MathQuestion {
  const max = difficulty === 'easy' ? 10 : difficulty === 'medium' ? 20 : 30;
  const a = randInt(1, max);
  const b = randInt(1, max);

  if (Math.random() > 0.5) {
    return makeQuestion(
      0,
      `What is ${a} + ${b}?`,
      `हल कीजिए: ${a} + ${b} = ?`,
      a + b
    );
  }
  const big = Math.max(a, b);
  const small = Math.min(a, b);
  return makeQuestion(
    0,
    `What is ${big} − ${small}?`,
    `हल कीजिए: ${big} − ${small} = ?`,
    big - small
  );
}

/** Classes 3–4: Two-digit operations, intro multiplication & division */
function generatePrimary2(difficulty: Difficulty): MathQuestion {
  const op = Math.random();
  if (difficulty === 'easy') {
    const a = randInt(10, 50);
    const b = randInt(1, 20);
    if (op < 0.4) {
      return makeQuestion(
        0,
        `Solve: ${a} + ${b} = ?`,
        `हल कीजिए: ${a} + ${b} = ?`,
        a + b
      );
    }
    if (op < 0.75) {
      return makeQuestion(
        0,
        `Solve: ${a} − ${b} = ?`,
        `हल कीजिए: ${a} − ${b} = ?`,
        a - b
      );
    }
    const x = randInt(2, 5);
    const y = randInt(2, 5);
    return makeQuestion(
      0,
      `Multiply: ${x} × ${y} = ?`,
      `गुणा कीजिए: ${x} × ${y} = ?`,
      x * y
    );
  }

  if (difficulty === 'medium') {
    const a = randInt(20, 100);
    const b = randInt(10, 50);
    if (op < 0.35) {
      return makeQuestion(
        0,
        `Solve: ${a} + ${b} = ?`,
        `हल कीजिए: ${a} + ${b} = ?`,
        a + b
      );
    }
    if (op < 0.65) {
      const big = Math.max(a, b);
      const small = Math.min(a, b);
      return makeQuestion(
        0,
        `Solve: ${big} − ${small} = ?`,
        `हल कीजिए: ${big} − ${small} = ?`,
        big - small
      );
    }
    const x = randInt(2, 9);
    const y = randInt(2, 9);
    return makeQuestion(
      0,
      `Multiply: ${x} × ${y} = ?`,
      `गुणा कीजिए: ${x} × ${y} = ?`,
      x * y
    );
  }

  // Hard
  const a = randInt(50, 200);
  const b = randInt(20, 100);
  if (op < 0.3) {
    return makeQuestion(
      0,
      `Solve: ${a} + ${b} = ?`,
      `हल कीजिए: ${a} + ${b} = ?`,
      a + b
    );
  }
  if (op < 0.6) {
    return makeQuestion(
      0,
      `Solve: ${a} − ${b} = ?`,
      `हल कीजिए: ${a} − ${b} = ?`,
      a - b
    );
  }
  if (op < 0.8) {
    const divisor = randInt(2, 9);
    const quotient = randInt(2, 10);
    const dividend = divisor * quotient;
    return makeQuestion(
      0,
      `Divide: ${dividend} ÷ ${divisor} = ?`,
      `भाग दीजिए: ${dividend} ÷ ${divisor} = ?`,
      quotient
    );
  }
  const x = randInt(3, 12);
  const y = randInt(3, 12);
  return makeQuestion(
    0,
    `Multiply: ${x} × ${y} = ?`,
    `गुणा कीजिए: ${x} × ${y} = ?`,
    x * y
  );
}

/** Classes 5–6: Multiplication, division, order of operations */
function generateMiddle1(difficulty: Difficulty): MathQuestion {
  const op = Math.random();
  if (difficulty === 'easy') {
    if (op < 0.4) {
      const x = randInt(2, 10);
      const y = randInt(2, 10);
      return makeQuestion(
        0,
        `Multiply: ${x} × ${y} = ?`,
        `गुणा कीजिए: ${x} × ${y} = ?`,
        x * y
      );
    }
    if (op < 0.7) {
      const divisor = randInt(2, 9);
      const quotient = randInt(2, 9);
      const dividend = divisor * quotient;
      return makeQuestion(
        0,
        `Divide: ${dividend} ÷ ${divisor} = ?`,
        `भाग दीजिए: ${dividend} ÷ ${divisor} = ?`,
        quotient
      );
    }
    const a = randInt(10, 50);
    const b = randInt(10, 50);
    return makeQuestion(
      0,
      `Solve: ${a} + ${b} = ?`,
      `हल कीजिए: ${a} + ${b} = ?`,
      a + b
    );
  }

  if (difficulty === 'medium') {
    if (op < 0.35) {
      const x = randInt(5, 15);
      const y = randInt(5, 12);
      return makeQuestion(
        0,
        `Multiply: ${x} × ${y} = ?`,
        `गुणा कीजिए: ${x} × ${y} = ?`,
        x * y
      );
    }
    if (op < 0.65) {
      const divisor = randInt(3, 12);
      const quotient = randInt(3, 15);
      const dividend = divisor * quotient;
      return makeQuestion(
        0,
        `Divide: ${dividend} ÷ ${divisor} = ?`,
        `भाग दीजिए: ${dividend} ÷ ${divisor} = ?`,
        quotient
      );
    }
    const a = randInt(2, 8);
    const b = randInt(2, 5);
    const c = randInt(1, 10);
    return makeQuestion(
      0,
      `Calculate: ${a} × ${b} + ${c} = ?`,
      `मान ज्ञात कीजिए: ${a} × ${b} + ${c} = ?`,
      a * b + c
    );
  }

  // Hard
  if (op < 0.4) {
    const x = randInt(12, 25);
    const y = randInt(5, 15);
    return makeQuestion(
      0,
      `Multiply: ${x} × ${y} = ?`,
      `गुणा कीजिए: ${x} × ${y} = ?`,
      x * y
    );
  }
  const a = randInt(3, 10);
  const b = randInt(2, 6);
  const c = randInt(2, 8);
  const d = randInt(1, 5);
  return makeQuestion(
    0,
    `Calculate: ${a} × ${b} + ${c} × ${d} = ?`,
    `मान ज्ञात कीजिए: ${a} × ${b} + ${c} × ${d} = ?`,
    a * b + c * d
  );
}

/** Classes 7–8: Exponents, negative numbers, percentages, cubes */
function generateMiddle2(difficulty: Difficulty): MathQuestion {
  const op = Math.random();
  if (difficulty === 'easy') {
    if (op < 0.35) {
      const base = randInt(2, 8);
      return makeQuestion(
        0,
        `What is ${base}²?`,
        `${base}² का मान क्या होगा?`,
        base * base
      );
    }
    if (op < 0.7) {
      const a = randInt(-10, -1);
      const b = randInt(1, 15);
      return makeQuestion(
        0,
        `Calculate: (${a}) + ${b} = ?`,
        `मान ज्ञात कीजिए: (${a}) + ${b} = ?`,
        a + b
      );
    }
    const percent = [10, 20, 25, 50][randInt(0, 3)];
    const value = randInt(2, 20) * (100 / percent);
    const ans = (percent / 100) * value;
    return makeQuestion(
      0,
      `What is ${percent}% of ${value}?`,
      `${value} का ${percent}% कितना होगा?`,
      ans
    );
  }

  if (difficulty === 'medium') {
    if (op < 0.3) {
      const base = randInt(2, 12);
      return makeQuestion(
        0,
        `What is ${base}²?`,
        `${base}² का मान क्या होगा?`,
        base * base
      );
    }
    if (op < 0.55) {
      const a = randInt(-20, -1);
      const b = randInt(-15, -1);
      return makeQuestion(
        0,
        `Calculate: (${a}) + (${b}) = ?`,
        `मान ज्ञात कीजिए: (${a}) + (${b}) = ?`,
        a + b
      );
    }
    if (op < 0.8) {
      const a = randInt(-8, -1);
      const b = randInt(2, 8);
      return makeQuestion(
        0,
        `Calculate: (${a}) × ${b} = ?`,
        `मान ज्ञात कीजिए: (${a}) × ${b} = ?`,
        a * b
      );
    }
    const base = randInt(2, 5);
    return makeQuestion(
      0,
      `What is ${base}³?`,
      `${base}³ का मान क्या होगा?`,
      base ** 3
    );
  }

  // Hard
  if (op < 0.3) {
    const base = randInt(2, 15);
    return makeQuestion(
      0,
      `What is ${base}²?`,
      `${base}² का मान क्या होगा?`,
      base * base
    );
  }
  if (op < 0.6) {
    const a = randInt(-15, -1);
    const b = randInt(-12, -1);
    return makeQuestion(
      0,
      `Calculate: (${a}) × (${b}) = ?`,
      `मान ज्ञात कीजिए: (${a}) × (${b}) = ?`,
      a * b
    );
  }
  const base = randInt(2, 6);
  return makeQuestion(
    0,
    `What is ${base}³?`,
    `${base}³ का मान क्या होगा?`,
    base ** 3
  );
}

/** Classes 9–10: Algebraic expressions, quadratics, geometry basics */
function generateSecondary1(difficulty: Difficulty): MathQuestion {
  const op = Math.random();
  if (difficulty === 'easy') {
    if (op < 0.45) {
      const x = randInt(2, 15);
      const coeff = randInt(2, 6);
      const product = coeff * x;
      return makeQuestion(
        0,
        `If ${coeff}x = ${product}, then x = ?`,
        `यदि ${coeff}x = ${product} है, तो x का मान क्या होगा?`,
        x
      );
    }
    const n = randInt(2, 15);
    return makeQuestion(
      0,
      `What is √${n * n}?`,
      `√${n * n} का वर्गमूल क्या होगा?`,
      n
    );
  }

  if (difficulty === 'medium') {
    if (op < 0.35) {
      const a = randInt(1, 8);
      const b = randInt(1, 5);
      return makeQuestion(
        0,
        `Evaluate: (${a} + ${b})² = ?`,
        `(${a} + ${b})² का मान क्या होगा?`,
        (a + b) ** 2
      );
    }
    if (op < 0.65) {
      const x = randInt(1, 10);
      const a = randInt(2, 5);
      const b = randInt(1, 10);
      const c = a * x + b;
      return makeQuestion(
        0,
        `If ${a}x + ${b} = ${c}, then x = ?`,
        `यदि ${a}x + ${b} = ${c} है, तो x का मान क्या होगा?`,
        x
      );
    }
    const n = randInt(2, 20);
    return makeQuestion(
      0,
      `What is √${n * n}?`,
      `√${n * n} का वर्गमूल क्या होगा?`,
      n
    );
  }

  // Hard
  if (op < 0.4) {
    const a = randInt(2, 8);
    const b = randInt(1, 6);
    return makeQuestion(
      0,
      `Evaluate: (${a} + ${b})² = ?`,
      `(${a} + ${b})² का मान क्या होगा?`,
      (a + b) ** 2
    );
  }
  if (op < 0.7) {
    const a = randInt(2, 10);
    const b = randInt(1, 8);
    return makeQuestion(
      0,
      `Calculate: ${a}² − ${b}² = ?`,
      `${a}² − ${b}² का मान क्या होगा?`,
      a * a - b * b
    );
  }
  const triples = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [6, 8, 10]];
  const [ta, tb, tc] = triples[randInt(0, triples.length - 1)];
  return makeQuestion(
    0,
    `If a = ${ta} and b = ${tb}, then √(a² + b²) = ?`,
    `यदि a = ${ta} और b = ${tb} है, तो √(a² + b²) = ?`,
    tc
  );
}

/** Classes 11–12: Sequences, combinatorics, logarithms, algebra */
function generateSecondary2(difficulty: Difficulty): MathQuestion {
  const op = Math.random();
  if (difficulty === 'easy') {
    if (op < 0.35) {
      const a = randInt(1, 10);
      const d = randInt(1, 5);
      return makeQuestion(
        0,
        `Find the next term in AP: ${a}, ${a + d}, ${a + 2 * d}, __?`,
        `समान्तर श्रेणी का अगला पद क्या होगा: ${a}, ${a + d}, ${a + 2 * d}, __?`,
        a + 3 * d
      );
    }
    if (op < 0.65) {
      const n = randInt(3, 6);
      let fact = 1;
      for (let i = 2; i <= n; i++) fact *= i;
      return makeQuestion(
        0,
        `Calculate: ${n}! = ?`,
        `${n}! का मान क्या होगा?`,
        fact
      );
    }
    const n = randInt(4, 7);
    const r = randInt(1, 2);
    const ncr = Math.round(factorial(n) / (factorial(r) * factorial(n - r)));
    return makeQuestion(
      0,
      `Evaluate: C(${n}, ${r}) = ?`,
      `C(${n}, ${r}) का मान क्या होगा?`,
      ncr
    );
  }

  if (difficulty === 'medium') {
    if (op < 0.3) {
      const a = randInt(1, 5);
      const r = randInt(2, 3);
      return makeQuestion(
        0,
        `Find the next term in GP: ${a}, ${a * r}, ${a * r * r}, __?`,
        `गुणोत्तर श्रेणी का अगला पद क्या होगा: ${a}, ${a * r}, ${a * r * r}, __?`,
        a * r ** 3
      );
    }
    if (op < 0.55) {
      const n = randInt(5, 8);
      const r = randInt(2, 3);
      const ncr = Math.round(factorial(n) / (factorial(r) * factorial(n - r)));
      return makeQuestion(
        0,
        `Evaluate: C(${n}, ${r}) = ?`,
        `C(${n}, ${r}) का मान क्या होगा?`,
        ncr
      );
    }
    if (op < 0.8) {
      const exp = randInt(1, 5);
      const val = 10 ** exp;
      return makeQuestion(
        0,
        `Evaluate: log₁₀(${val}) = ?`,
        `log₁₀(${val}) का मान क्या होगा?`,
        exp
      );
    }
    const n = randInt(5, 7);
    let fact = 1;
    for (let i = 2; i <= n; i++) fact *= i;
    return makeQuestion(
      0,
      `Calculate: ${n}! = ?`,
      `${n}! का मान क्या होगा?`,
      fact
    );
  }

  // Hard
  if (op < 0.35) {
    const a = randInt(1, 5);
    const d = randInt(1, 4);
    const n = randInt(4, 8);
    const sum = (n / 2) * (2 * a + (n - 1) * d);
    return makeQuestion(
      0,
      `Sum of first ${n} terms of AP (a = ${a}, d = ${d}) = ?`,
      `समान्तर श्रेणी (a = ${a}, d = ${d}) के प्रथम ${n} पदों का योग = ?`,
      sum
    );
  }
  if (op < 0.65) {
    const n = randInt(5, 8);
    const r = randInt(2, 3);
    const npr = Math.round(factorial(n) / factorial(n - r));
    return makeQuestion(
      0,
      `Evaluate: P(${n}, ${r}) = ?`,
      `P(${n}, ${r}) का मान क्या होगा?`,
      npr
    );
  }
  const n = randInt(6, 10);
  const r = randInt(2, 3);
  const ncr = Math.round(factorial(n) / (factorial(r) * factorial(n - r)));
  return makeQuestion(
    0,
    `Evaluate: C(${n}, ${r}) = ?`,
    `C(${n}, ${r}) का मान क्या होगा?`,
    ncr
  );
}

function factorial(n: number): number {
  if (n <= 1) return 1;
  let result = 1;
  for (let i = 2; i <= n; i++) result *= i;
  return result;
}

// ---------- Public API ----------

/** Map class number (1–12) to the appropriate generator */
function getGenerator(classNum: number) {
  if (classNum <= 2) return generatePrimary1;
  if (classNum <= 4) return generatePrimary2;
  if (classNum <= 6) return generateMiddle1;
  if (classNum <= 8) return generateMiddle2;
  if (classNum <= 10) return generateSecondary1;
  return generateSecondary2;
}

/** Generate a batch of dual-localized questions for a given class and difficulty */
export function generateQuestions(
  classNum: number,
  difficulty: Difficulty,
  count: number = 10,
): MathQuestion[] {
  const gen = getGenerator(classNum);
  const questions: MathQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const q = gen(difficulty);
    q.id = i + 1;
    questions.push(q);
  }
  return questions;
}

/** Get the time limit (in seconds) per question based on difficulty */
export function getTimePerQuestion(difficulty: Difficulty): number {
  switch (difficulty) {
    case 'easy': return 20;
    case 'medium': return 15;
    case 'hard': return 12;
  }
}

/** Total number of questions per round */
export const QUESTIONS_PER_ROUND = 10;
