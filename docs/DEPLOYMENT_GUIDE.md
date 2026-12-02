# Deployment guide

## Vercel (production)

1. Push the branch you want to deploy.
2. Create a deployment for project `client-management` from that branch with the
   Next.js framework preset and `npm run build`.
3. Environment variables (Production + Preview + Development):
   - `MONGODB_URI` — Atlas SRV connection string, user with readWrite on the DB
   - `MONGODB_DB` — `client_management`
   - `AUTH_SECRET` — 32+ random bytes
4. Atlas → Network Access must allow the deployment (Vercel egress is not a fixed
   IP on Hobby, so `0.0.0.0/0` with a strong password is the practical option).
5. Verify with `GET /api/health`:
   `{"ok":true,"driver":"mongodb","mongoConfigured":true,"mongoError":null}`.
   If `driver` is `sqlite` on Vercel, the deployment is **not** persistent — treat
   it as broken and read `mongoError`.

## Local

```bash
npm install
cp .env.example .env
npm run dev      # http://localhost:3000, SQLite at data/app.db
```

## Docker (optional, API-less build)

```bash
docker build -t clientdesk .
docker run -p 3000:3000 -e MONGODB_URI=... -e AUTH_SECRET=... clientdesk
```

A `Dockerfile`/`docker-compose.yml` is not part of this repository yet; the
NestJS service and the compose stack are a later phase.
