export const apiUsageMessages = {
  total: (count: number) => `API calls: ${count.toLocaleString()}`,
  exhausted: (limit: number) => `You have used all ${limit} free API calls. You can keep using Q2A.`,
};
