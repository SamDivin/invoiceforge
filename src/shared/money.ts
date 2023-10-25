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
