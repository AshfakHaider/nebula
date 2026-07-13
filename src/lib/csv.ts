export interface ImportedEvent {
  external_id?: string;
  event_name: string;
  user_key?: string;
  occurred_at?: string;
  properties: Record<string, unknown>;
}

function parseRow(row: string) {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < row.length; index += 1) {
    const character = row[index];
    if (character === '"' && quoted && row[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === ',' && !quoted) {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += character;
    }
  }
  cells.push(cell.trim());
  return cells;
}

export function parseEventCsv(input: string): ImportedEvent[] {
  const rows = input.replace(/\r\n/g, '\n').split('\n').filter((row) => row.trim());
  if (rows.length < 2) throw new Error('CSV must contain a header and at least one event.');
  if (rows.length > 1001) throw new Error('CSV imports are limited to 1,000 events at a time.');

  const headers = parseRow(rows[0]).map((header) => header.toLowerCase());
  const eventNameIndex = headers.indexOf('event_name');
  if (eventNameIndex < 0) throw new Error('CSV requires an event_name column.');

  return rows.slice(1).map((row, rowIndex) => {
    const values = parseRow(row);
    const value = (name: string) => values[headers.indexOf(name)] || '';
    const eventName = values[eventNameIndex]?.trim();
    if (!eventName) throw new Error(`Row ${rowIndex + 2} is missing event_name.`);

    let properties: Record<string, unknown> = {};
    const rawProperties = value('properties_json');
    if (rawProperties) {
      try {
        properties = JSON.parse(rawProperties) as Record<string, unknown>;
      } catch {
        throw new Error(`Row ${rowIndex + 2} has invalid properties_json.`);
      }
    }
    if (value('channel')) properties.channel = value('channel');
    if (value('revenue')) {
      const revenue = Number(value('revenue'));
      if (!Number.isFinite(revenue)) throw new Error(`Row ${rowIndex + 2} has invalid revenue.`);
      properties.revenue = revenue;
    }

    const occurredAt = value('occurred_at');
    if (occurredAt && Number.isNaN(Date.parse(occurredAt))) {
      throw new Error(`Row ${rowIndex + 2} has invalid occurred_at.`);
    }

    return {
      event_name: eventName,
      external_id: value('external_id') || undefined,
      user_key: value('user_key') || undefined,
      occurred_at: occurredAt || undefined,
      properties,
    };
  });
}
