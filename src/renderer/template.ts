export interface MemberTemplateContext {
  user: string;
  username: string;
  userId?: string;
  server: string;
  memberCount: number;
  date?: string;
}

export function formatCurrentDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function renderTemplate(
  template: string,
  ctx: MemberTemplateContext,
  options: { allowMention?: boolean } = {},
): string {
  const mentionText =
    options.allowMention && ctx.userId ? `<@${ctx.userId}>` : `@${ctx.user}`;
  const dateText = ctx.date ?? formatCurrentDate();

  const map: Record<string, string> = {
    user: ctx.user,
    username: ctx.username,
    mention: mentionText,
    server: ctx.server,
    memberCount: String(ctx.memberCount),
    date: dateText,
  };

  return template.replace(/\{(user|username|mention|server|memberCount|date)\}/g, (match, key) => {
    return key in map ? map[key] : match;
  });
}
