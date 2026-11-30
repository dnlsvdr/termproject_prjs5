import { getAdminUsage, getAdminUsers } from "./api";
import type { EndpointUsage, RegisteredUser } from "./api";

const search = document.querySelector<HTMLInputElement>("#admin-email-search")!;
const role = document.querySelector<HTMLSelectElement>("#admin-role-filter")!;
const refresh = document.querySelector<HTMLButtonElement>("#admin-refresh")!;
const results = document.querySelector<HTMLElement>("#admin-users-results")!;
const rows = document.querySelector<HTMLTableSectionElement>("#admin-users")!;
const usersStatus = document.querySelector<HTMLElement>("#admin-users-status")!;
const usageTotal = document.querySelector<HTMLElement>("#admin-usage-total")!;
const endpointResults = document.querySelector<HTMLElement>("#admin-endpoints-results")!;
const endpointRows = document.querySelector<HTMLTableSectionElement>("#admin-endpoints")!;

let users: RegisteredUser[] | null = null;
let loadNumber = 0;

function renderUsers() {
  if (users === null) return;

  const query = search.value.trim().toLowerCase();
  const matches = users.filter((user) =>
    user.email.toLowerCase().includes(query) && (!role.value || user.role === role.value),
  );

  rows.replaceChildren();
  for (const user of matches) {
    const row = rows.insertRow();
    row.insertCell().textContent = user.email;
    const roleBadge = document.createElement("span");
    roleBadge.className = `admin-role admin-role--${user.role}`;
    roleBadge.textContent = user.role === "admin" ? "Administrator" : "User";
    row.insertCell().append(roleBadge);
    row.insertCell().textContent = user.registeredOn;
    row.insertCell().textContent = user.totalRequests.toLocaleString();
  }

  results.hidden = matches.length === 0;
  usersStatus.textContent = matches.length === 0
    ? "No matching users."
    : `Showing ${matches.length} of ${users.length} registered users.`;
}

function renderEndpointUsage(endpoints: EndpointUsage[]) {
  endpointRows.replaceChildren();
  for (const endpoint of endpoints) {
    const row = endpointRows.insertRow();
    row.insertCell().textContent = endpoint.method;
    row.insertCell().textContent = endpoint.endpoint;
    row.insertCell().textContent = endpoint.totalRequests.toLocaleString();
  }
  endpointResults.hidden = false;
}

export async function loadAdminDashboard() {
  const currentLoad = ++loadNumber;
  refresh.disabled = true;
  users = null;
  rows.replaceChildren();
  results.hidden = true;
  endpointResults.hidden = true;
  usersStatus.textContent = "Loading registered users…";
  usageTotal.textContent = "Loading API usage…";

  const [userList, usage] = await Promise.allSettled([getAdminUsers(), getAdminUsage()]);
  if (currentLoad !== loadNumber) return;

  if (userList.status === "fulfilled") {
    users = userList.value.users;
    renderUsers();
  } else {
    usersStatus.textContent = "Could not load registered users. Try refreshing.";
  }

  if (usage.status === "fulfilled") {
    renderEndpointUsage(usage.value.endpoints);
    usageTotal.textContent = `${usage.value.totalRequests.toLocaleString()} recorded requests`;
  } else {
    usageTotal.textContent = "Could not load API usage. Try refreshing.";
  }
  refresh.disabled = false;
}

export function resetAdminDashboard() {
  // Ignore any response that arrives after the account has signed out.
  loadNumber++;
  users = null;
  search.value = "";
  role.value = "";
  rows.replaceChildren();
  results.hidden = true;
  endpointRows.replaceChildren();
  endpointResults.hidden = true;
  usersStatus.textContent = "";
  usageTotal.textContent = "";
}

search.addEventListener("input", renderUsers);
role.addEventListener("change", renderUsers);
refresh.addEventListener("click", () => void loadAdminDashboard());
