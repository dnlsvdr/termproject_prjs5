export const apiUsageMessages = {
  total: (count: number) => `API calls: ${count.toLocaleString()}`,
  exhausted: (limit: number) => `You have used all ${limit} free API calls. You can keep using Q2A.`,
};

export const directoryMessages = {
  loadingUsers: "Loading users…",
  noUsers: "No users yet.",
  usersLoadError: "Could not load users.",
};
