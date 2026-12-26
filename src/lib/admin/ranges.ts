// The dashboard's date filter choices (D-97), shared by the page and the server queries.
export const RANGES = {
  today: 'Today',
  yesterday: 'Yesterday',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  month: 'This month',
  lastmonth: 'Last month',
} as const;
export type RangeKey = keyof typeof RANGES;
