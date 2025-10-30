## Realtime Trip Concierge — Cloudflare Agents SDK sample

What this shows:
- Workers AI (Llama 3.3) streaming responses
- Durable Objects for per-session memory
- D1 for trip storage, KV for cache
- Minimal approval gate for write actions
- Cron trigger to schedule reminders

### Prereqs
- Node 18+
- `npm i -g wrangler`

### Setup
1) Install deps (types optional)
```
npm install
```

2) Create local D1 and seed (migrations are optional here)
```
npm run db:seed
```

3) Dev
```
npm run dev
```
Open http://localhost:8787

### Demo script (3–5 min)
1) Ask: "Plan 3 days in NYC with museums and pizza"
   - Observe streaming plan.
2) Save a proposed trip (approval required):
```
curl -X POST http://localhost:8787/api/save_trip \
  -H 'content-type: application/json' \
  -H 'x-approve: true' \
  -d '{"userId":"demo-user","city":"New York","start":"2025-11-10","end":"2025-11-13","notes":"Museums and pizza"}'
```
3) Cron (simulated by Wrangler) will cache reminders for near-term trips.

### Notes
- This scaffold is ready to extend with the Agents SDK tool-calling and Realtime voice (Pages/RTC). Replace the simple prompt with structured tools and approval middleware.

