import { apiUsageMessages } from "./messages";

let latestCount = 0;

export function setApiUsageVisible(visible: boolean) {
  const usage = document.querySelector<HTMLElement>("#api-usage");
  if (usage) usage.hidden = !visible;
}

export function updateApiUsage(headers: Headers) {
  const countHeader = headers.get("X-API-Usage-Count");
  if (countHeader === null) return;

  const count = Number(countHeader);
  if (count < latestCount) return;
  latestCount = count;

  const badge = document.querySelector<HTMLElement>("#usage-badge");
  const warning = document.querySelector<HTMLElement>("#usage-warning");
  if (!badge || !warning) return;

  badge.textContent = apiUsageMessages.total(count);
  const exhausted = headers.get("X-API-Allowance-Exhausted") === "true";
  warning.hidden = !exhausted;
  if (exhausted) {
    const limit = Number(headers.get("X-API-Free-Limit"));
    warning.textContent = apiUsageMessages.exhausted(limit);
  }
}
