import { getTags, getUsers } from "./api";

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
  list.textContent = "Loading users…";
  try {
    const { users } = await getUsers();
    list.replaceChildren();
    if (users.length === 0) {
      list.textContent = "No users yet.";
      return;
    }

    const members = document.createElement("ul");
    for (const user of users) {
      const member = document.createElement("li");
      const role = user.role === "admin" ? "Administrator" : "User";
      member.textContent = `${user.displayName} · ${role} · Joined ${user.joinedOn}`;
      members.append(member);
    }
    list.append(members);
  } catch (error) {
    list.textContent = error instanceof Error ? error.message : "Could not load users.";
  }
}
