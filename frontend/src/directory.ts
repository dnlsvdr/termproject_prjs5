import { getTags, getUsers } from "./api";
import type { DirectoryMember } from "./api";
import { directoryMessages } from "./messages";

const joinDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });

export function createTagLink(tag: string) {
  const link = document.createElement("a");
  link.className = "tag-badge";
  link.href = `./?tag=${encodeURIComponent(tag)}`;
  link.textContent = tag;
  return link;
}

export async function loadTags(list: HTMLElement) {
  list.textContent = "Loading tags…";
  try {
    const { tags } = await getTags();
    list.replaceChildren();
    if (tags.length === 0) {
      list.textContent = "No tags yet.";
    }

    for (const tag of tags) {
      const link = createTagLink(tag.name);
      link.textContent = `${tag.name} (${tag.questionCount})`;
      list.append(link);
    }
  } catch (error) {
    list.textContent = error instanceof Error ? error.message : "Could not load tags.";
  }
}

export async function loadUsers(list: HTMLElement) {
  list.textContent = directoryMessages.loadingUsers;
  try {
    const { users } = await getUsers();
    list.replaceChildren();
    if (users.length === 0) {
      list.textContent = directoryMessages.noUsers;
      return;
    }

    const members = document.createElement("ul");
    members.className = "member-list";
    for (const user of users) {
      members.append(createMemberCard(user));
    }
    list.append(members);
  } catch (error) {
    list.textContent = error instanceof Error ? error.message : directoryMessages.usersLoadError;
  }
}

function createMemberCard(user: DirectoryMember) {
  const card = document.createElement("li");
  card.className = "member-card";

  const heading = document.createElement("div");
  heading.className = "member-heading";
  const name = document.createElement("h2");
  name.textContent = user.displayName;
  heading.append(name);

  if (user.role === "admin") {
    const badge = document.createElement("span");
    badge.className = "admin-role admin-role--admin";
    badge.textContent = "Administrator";
    heading.append(badge);
  }

  const joined = document.createElement("p");
  joined.className = "muted";
  const date = document.createElement("time");
  date.dateTime = user.joinedOn;
  date.textContent = joinDateFormat.format(new Date(user.joinedOn));
  joined.append("Joined ", date);

  const stats = document.createElement("dl");
  stats.className = "member-stats";
  stats.append(
    createMemberStat("Questions asked", user.questionCount),
    createMemberStat("Questions answered", user.answeredQuestionCount),
  );

  card.append(heading, joined, stats);
  return card;
}

function createMemberStat(label: string, value: number) {
  const stat = document.createElement("div");
  const term = document.createElement("dt");
  term.textContent = label;
  const count = document.createElement("dd");
  count.textContent = value?.toLocaleString() ?? "—";
  stat.append(term, count);
  return stat;
}
