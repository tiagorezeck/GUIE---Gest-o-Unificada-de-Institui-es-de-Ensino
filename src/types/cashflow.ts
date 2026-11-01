export interface DailyChartPoint {
  day: string;
  fullDate?: string;
  income: number;
  expense: number;
  balance: number;
  accumulatedBalance?: number;
}
