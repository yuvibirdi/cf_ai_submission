import type { Env } from "./index";

export async function browserSearch(env: Env, query: string): Promise<string> {
  // Minimal stub: use a public search endpoint or documentation pages.
  // For demo purposes, return static hints to avoid external dependencies.
  const now = new Date().toISOString().split("T")[0];
  return `Searched web on ${now} for: ${query}. Found popular museums (MoMA, Met), pizza spots (Di Fara, Joe's).`;
}

export async function saveTrip(env: Env, trip: { id?: string; userId: string; city: string; start: string; end: string; notes?: string }): Promise<void> {
  const id = trip.id ?? crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO trips (id, user_id, city, start_date, end_date, notes) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
  ).bind(id, trip.userId, trip.city, trip.start, trip.end, trip.notes ?? null).run();
}

export async function embedPreference(env: Env, userId: string, text: string): Promise<void> {
  // Placeholder for Vectorize; in demo store in KV for quick retrieval
  await env.CACHE.put(`pref:${userId}`, text, { expirationTtl: 60 * 60 * 24 });
}

export function requireApproval(request: Request): void {
  const approved = request.headers.get("x-approve");
  if (approved !== "true") {
    throw new Error("Action requires approval. Add header x-approve: true");
  }
}


