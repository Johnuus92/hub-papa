/**
 * Valutatore di espressioni aritmetiche senza eval.
 * Supporta + - * / ^ parentesi, virgola o punto decimale e "x%" (= x/100).
 */
export function evaluate(input: string): number {
  const src = input.replace(/\s+/g, "").replace(/,/g, ".").replace(/[×x]/g, "*").replace(/÷/g, "/");
  let i = 0;

  const peek = () => src[i];
  const eat = (c: string) => {
    if (src[i] === c) {
      i++;
      return true;
    }
    return false;
  };

  function expr(): number {
    let v = term();
    for (;;) {
      if (eat("+")) v += term();
      else if (eat("-")) v -= term();
      else return v;
    }
  }

  function term(): number {
    let v = power();
    for (;;) {
      if (eat("*")) v *= power();
      else if (eat("/")) v /= power();
      else return v;
    }
  }

  function power(): number {
    const base = unary();
    if (eat("^")) return Math.pow(base, power());
    return base;
  }

  function unary(): number {
    if (eat("-")) return -unary();
    if (eat("+")) return unary();
    return postfix();
  }

  function postfix(): number {
    let v = primary();
    while (eat("%")) v /= 100;
    return v;
  }

  function primary(): number {
    if (eat("(")) {
      const v = expr();
      if (!eat(")")) throw new Error("Parentesi non chiusa");
      return v;
    }
    const start = i;
    while (i < src.length && /[0-9.]/.test(src[i])) i++;
    if (start === i) throw new Error(`Carattere inatteso: ${peek() ?? "fine"}`);
    const n = Number(src.slice(start, i));
    if (Number.isNaN(n)) throw new Error("Numero non valido");
    return n;
  }

  if (!src) return 0;
  const result = expr();
  if (i < src.length) throw new Error(`Carattere inatteso: ${src[i]}`);
  return result;
}

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return "Errore";
  return n.toLocaleString("it-IT", { maximumFractionDigits: 10 });
}
