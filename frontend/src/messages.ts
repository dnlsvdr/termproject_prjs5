export const apiUsageMessages = {
  total: (count: number) => `API calls: ${count.toLocaleString()}`,
  exhausted: (limit: number) => `You have used all ${limit} free API calls. You can keep using Q2A.`,
};

export const directoryMessages = {
  loadingUsers: "Loading users…",
  noUsers: "No users yet.",
  usersLoadError: "Could not load users.",
};

export const questionMessages = {
  loading: "Loading question…",
  saving: "Saving question…",
  updated: "Question updated.",
  confirmDelete: "Delete this question and its answers? This cannot be undone.",
  deleting: "Deleting question…",
};