export const queries = [
  'SELECT id, total_cents FROM orders WHERE customer_id = 42 ORDER BY id',
  'SELECT id, created_at FROM orders ORDER BY created_at DESC, id DESC LIMIT 100',
  'SELECT id, total_cents FROM orders WHERE customer_id = 42 ORDER BY created_at DESC, id DESC LIMIT 10',
];
export const indexes = [
  'CREATE INDEX by_customer ON orders(customer_id)',
  'CREATE INDEX by_time ON orders(created_at DESC, id DESC)',
  'CREATE INDEX by_customer_time ON orders(customer_id, created_at DESC, id DESC)',
];
export interface PgCase {
  size: number;
  query: number;
  index: number;
}
export interface PgMeasurement {
  plan: string[];
  median: number;
}
export interface PgResult {
  before: PgMeasurement;
  after: PgMeasurement;
  rows: number;
  version: string;
}
export function describePlan(value: unknown): string[] {
  const root = Array.isArray(value) ? value[0] : value;
  const nodes: string[] = [];
  function read(v: unknown, depth: number) {
    if (!v || typeof v !== 'object' || depth > 40 || nodes.length >= 500)
      throw Error('Invalid plan');
    const node = v as Record<string, unknown>;
    if (typeof node['Node Type'] !== 'string') throw Error('Invalid plan node');
    const label = (key: string) => (typeof node[key] === 'string' ? node[key] : '');
    nodes.push(
      '  '.repeat(depth) +
        [
          node['Node Type'],
          label('Relation Name'),
          label('Index Name'),
          Number.isFinite(node['Plan Rows']) ? '≈ ' + node['Plan Rows'] : '',
        ]
          .filter(Boolean)
          .join(' · '),
    );
    if (node.Plans !== undefined) {
      if (!Array.isArray(node.Plans)) throw Error('Invalid children');
      for (const child of node.Plans) read(child, depth + 1);
    }
  }
  read(root?.Plan, 0);
  return nodes;
}
