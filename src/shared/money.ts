export function roundEven(n: bigint, d: bigint): bigint {
  const q = n / d,
    r = n % d;
  return r * 2n > d || (r * 2n === d && q % 2n !== 0n) ? q + 1n : q;
}
export type Line = {
  id: string;
  description: string;
  quantity: number;
  unit_rwf: number;
  tax_bps: number;
  milestone_id: string | null;
  source_line_id?: string | null;
  fixed_tax_rwf?: string | null;
};
export function totalLines(lines: Line[]) {
  let subtotal = 0n,
    tax = 0n;
  const items = lines.map((l) => {
    const base = BigInt(l.quantity) * BigInt(l.unit_rwf),
      t =
        l.fixed_tax_rwf != null
          ? BigInt(l.fixed_tax_rwf)
          : roundEven(base * BigInt(l.tax_bps), 10000n);
    subtotal += base;
    tax += t;
    return {
      ...l,
      subtotalRwf: base.toString(),
      taxRwf: t.toString(),
      totalRwf: (base + t).toString(),
    };
  });
  return {
    lines: items,
    subtotalRwf: subtotal.toString(),
    taxRwf: tax.toString(),
    totalRwf: (subtotal + tax).toString(),
  };
}
export function canonical(value: any): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  return (
    "{" +
    Object.keys(value)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonical(value[k]))
      .join(",") +
    "}"
  );
}
