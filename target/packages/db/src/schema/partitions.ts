export type PartitionConfig = {
  tableName: string;
  partitionKey: string;
  interval: 'daily' | 'weekly' | 'monthly';
  retentionDays: number;
};

export function generatePartitionSQL(config: PartitionConfig, date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  let partitionName: string;
  let rangeStart: string;
  let rangeEnd: string;

  if (config.interval === 'daily') {
    partitionName = `${config.tableName}_${year}${month}${day}`;
    rangeStart = `${year}-${month}-${day}`;
    const next = new Date(date);
    next.setDate(next.getDate() + 1);
    rangeEnd = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
  } else if (config.interval === 'weekly') {
    partitionName = `${config.tableName}_${year}w${Math.ceil(date.getDate() / 7)}`;
    rangeStart = `${year}-${month}-${day}`;
    const next = new Date(date);
    next.setDate(next.getDate() + 7);
    rangeEnd = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
  } else {
    partitionName = `${config.tableName}_${year}${month}`;
    rangeStart = `${year}-${month}-01`;
    const next = new Date(year, date.getMonth() + 1, 1);
    rangeEnd = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
  }

  return `CREATE TABLE IF NOT EXISTS ${partitionName} PARTITION OF ${config.tableName} FOR VALUES FROM ('${rangeStart}') TO ('${rangeEnd}');`;
}

export function generateDropPartitionSQL(tableName: string, partitionName: string): string {
  return `DROP TABLE IF EXISTS ${partitionName};`;
}
