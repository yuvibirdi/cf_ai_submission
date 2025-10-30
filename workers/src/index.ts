import { browserSearch, saveTrip, embedPreference, requireApproval } from "./tools";
// Minimal local type aliases to avoid external type dependency during scaffolding
type DurableObjectNamespace = any;
type D1Database = any;
type KVNamespace = any;
type ExecutionContext = any;
type ScheduledEvent = any;

export interface Env {
  AI: any;
  SESSION_DO: DurableObjectNamespace;
  DB: D1Database;
  CACHE: KVNamespace;
  MODEL_ID: string;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return new Response(await getIndexHtml(), { headers: { "content-type": "text/html; charset=utf-8" } });
    }

    if (request.method === "GET" && url.pathname === "/favicon.ico") {
      // 1x1 transparent PNG
      const png = Uint8Array.from(atob(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII="
      ), c => c.charCodeAt(0));
      return new Response(png, { headers: { "content-type": "image/png" } });
    }

    if (url.pathname === "/public/app.js") {
      return new Response(await getClientJs(), { headers: { "content-type": "application/javascript; charset=utf-8" } });
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      return handleChat(request, env, ctx);
    }

    if (url.pathname === "/api/save_trip" && request.method === "POST") {
      try {
        requireApproval(request);
        const trip: any = await request.json();
        await saveTrip(env, {
          userId: trip.userId ?? "demo-user",
          city: trip.city ?? "New York",
          start: trip.start ?? "2025-11-10",
          end: trip.end ?? "2025-11-13",
          notes: trip.notes ?? ""
        });
        return Response.json({ ok: true });
      } catch (e: any) {
        return Response.json({ ok: false, error: String(e?.message || e) }, { status: 400 });
      }
    }

    return new Response("Not Found", { status: 404 });
  },

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    // Find trips starting within next 2 days and cache a reminder marker
    try {
      const now = new Date();
      const twoDays = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
      const res: any = await env.DB.prepare(
        `SELECT id, user_id, city, start_date FROM trips WHERE DATE(start_date) <= DATE(?1) AND DATE(start_date) >= DATE(?2)`
      ).bind(twoDays.toISOString().slice(0, 10), now.toISOString().slice(0, 10)).all();
      const rows = res?.results ?? [];
      for (const row of rows) {
        await env.CACHE.put(`reminder:${row.id}`, JSON.stringify(row), { expirationTtl: 3600 });
      }
    } catch (err) {
      // no-op in demo
    }
  }
};

async function handleChat(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const body = await request.json().catch(() => ({}));
  const { sessionId = crypto.randomUUID(), message = "" } = body as { sessionId?: string; message?: string };

  const id = env.SESSION_DO.idFromName(sessionId);
  const stub = env.SESSION_DO.get(id);
  const response = await stub.fetch("https://do/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "chat", message })
  });

  const history = await response.json() as { messages: Array<{ role: string; content: string }> };

  const aiStream = await streamModel(env, history.messages);

  return new Response(aiStream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-store"
    }
  });
}

async function streamModel(env: Env, messages: Array<{ role: string; content: string }>): Promise<ReadableStream> {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start: async (controller) => {
      try {
        // Simple prompt construction. Replace with Agents SDK tool calling later.
        const prompt = messages.map(m => `${m.role.toUpperCase()}: ${m.content}`).join("\n") + "\nASSISTANT:";

        // Workers AI streaming generation
        const resp = await env.AI.run(env.MODEL_ID, { prompt, stream: true });
        for await (const chunk of resp) {
          const token = typeof chunk === "string" ? chunk : chunk.response ?? "";
          controller.enqueue(encoder.encode(`data: ${token}\n\n`));
        }
        controller.enqueue(encoder.encode("event: done\ndata: [DONE]\n\n"));
        controller.close();
      } catch (err: any) {
        controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify(String(err))}\n\n`));
        controller.close();
      }
    }
  });
  return stream;
}

async function getIndexHtml(): Promise<string> {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Realtime Trip Concierge</title>
    <style>
      body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; margin: 0; display: grid; grid-template-rows: 1fr auto; height: 100vh; }
      #chat { padding: 16px; overflow-y: auto; }
      .msg { margin: 8px 0; max-width: 720px; }
      .user { color: #0b5cff; }
      .assistant { color: #0a0; }
      form { display: flex; gap: 8px; padding: 12px; border-top: 1px solid #eee; }
      input, button { font-size: 16px; }
      input { flex: 1; padding: 10px; border: 1px solid #ddd; border-radius: 8px; }
      button { padding: 10px 14px; border: none; background: #0b5cff; color: white; border-radius: 8px; }
      #status { padding: 0 16px 8px; color: #666; font-size: 12px; }
    </style>
  </head>
  <body>
    <div id="chat"></div>
    <div id="status">Connected</div>
    <form id="form">
      <input id="input" placeholder="Ask: Plan 3 days in NYC with museums and pizza" />
      <button type="submit">Send</button>
    </form>
    <script src="/public/app.js" type="module"></script>
  </body>
</html>`;
}

async function getClientJs(): Promise<string> {
  return `const chat = document.getElementById('chat');
const form = document.getElementById('form');
const input = document.getElementById('input');
const status = document.getElementById('status');
let sessionId = localStorage.getItem('sessionId') || crypto.randomUUID();
localStorage.setItem('sessionId', sessionId);

function add(role, text) {
  const div = document.createElement('div');
  div.className = 'msg ' + role;
  div.textContent = (role === 'user' ? 'You: ' : 'Agent: ') + text;
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const message = input.value.trim();
  if (!message) return;
  add('user', message);
  input.value = '';
  try {
    const res = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId, message }) });
    if (!res.ok || !res.body) {
      console.error('Chat request failed', res.status, await res.text());
      add('assistant', 'Sorry, the agent request failed. Check console.');
      return;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let acc = '';
    const render = () => {
      if (!acc) return;
      if (!window._assistantDiv) {
        window._assistantDiv = document.createElement('div');
        window._assistantDiv.className = 'msg assistant';
        chat.appendChild(window._assistantDiv);
      }
      window._assistantDiv.textContent = 'Agent: ' + acc;
      chat.scrollTop = chat.scrollHeight;
    };
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop();
      for (const part of parts) {
        if (part.startsWith('data: ')) {
          const token = part.slice(6);
          acc += token;
          render();
        }
      }
    }
  } catch (err) {
    console.error('Chat error', err);
    add('assistant', 'Error sending prompt. See console for details.');
  }
});`;
}

export class SessionDurableObject {
  private state: any;
  private messages: Array<{ role: string; content: string }> = [];

  constructor(state: any, env: Env) {
    this.state = state;
    this.state.blockConcurrencyWhile(async () => {
      const stored: any = await this.state.storage.get("messages");
      if (stored) this.messages = stored;
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/session") {
      const body: any = await request.json();
      if (body?.type === "chat" && typeof body.message === "string") {
        this.messages.push({ role: "user", content: body.message });
        await this.state.storage.put("messages", this.messages);
      }
      return Response.json({ messages: this.messages.slice(-16) });
    }
    return new Response("Not Found", { status: 404 });
  }
}


