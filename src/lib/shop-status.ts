export function isAgentOnline(lastSeen: string | null, now: number): boolean {
  if (!lastSeen) return false;
  const timestamp = new Date(lastSeen).getTime();
  return Number.isFinite(timestamp) && now >= timestamp && now - timestamp <= 30_000;
}