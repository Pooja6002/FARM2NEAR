# FARM2NEAR — Production AWS Deployment Architecture

## Recommended Topology

```text
Users (Browser / Mobile)
        │ HTTPS (ACM TLS)
        ▼
Route 53 (farm2near.in)
   ├── app.farm2near.in ──► CloudFront + S3 (Vite static client/dist)
   └── api.farm2near.in ──► Application Load Balancer (sticky WS sessions)
                                     │
                                     ▼
                           ECS Fargate (farm2near-server container)
                             ├── REST API (/api/v1/*)
                             ├── Socket.IO (/socket.io/*)
                             ├── Razorpay Webhook (/api/v1/payments/webhooks/razorpay)
                             └── Structured JSON logs → CloudWatch Logs
                                     │
                     ┌───────────────┴───────────────┐
                     ▼                               ▼
         Amazon RDS PostgreSQL 17          Amazon ElastiCache Redis
       (Multi-AZ, automated backups,      (@socket.io/redis-adapter +
          pg_trgm, encrypted)               shared rate limits)
```

External Managed Services:
- **Cloudinary** (`CLOUDINARY_*`): Public product images + authenticated private KYC docs.
- **Razorpay** (`RAZORPAY_*`): Test Mode in staging; Live keys only after legal/business sign-off.
- **SES / SMTP** (`SMTP_*`): Transactional verification & order status emails.
- **AWS Secrets Manager / SSM Parameter Store**: Injects all secrets into ECS task definitions (zero `.env` files in container images).

## Environment Separation

| Setting | Staging | Production |
|---|---|---|
| `NODE_ENV` | `production` | `production` |
| `CLIENT_ORIGIN` | `https://staging.farm2near.in` | `https://app.farm2near.in` |
| `DATABASE_URL` | RDS Staging (`sslmode=require`) | RDS Prod Multi-AZ (`sslmode=require`) |
| `RAZORPAY_KEY_ID` | `rzp_test_...` | `rzp_live_...` *(post sign-off only)* |
| `CLOUDINARY_*` | `farm2near/staging` folder | `farm2near/prod` folder |

## Release & Migration Steps

1. **CI Gate:** Run `npm run typecheck`, `npm test` (including PostgreSQL integration tests), `npm run build`, and `npm audit --audit-level=high`.
2. **Pre-Migration Backup:** Take an RDS snapshot before applying schema changes.
3. **Build & Push Images:** Build `server/Dockerfile` and push to Amazon ECR tagged with the git commit SHA.
4. **Migrate Forward-Only:** Run a one-off ECS task executing `npx prisma migrate deploy --schema=server/prisma/schema.prisma`. Never run `prisma db push` or `migrate reset` in staging/production.
5. **Deploy Backend:** Roll out ECS Fargate service; ALB checks `GET /api/v1/health/ready` (`200 OK`).
6. **Deploy Frontend:** Build `client/dist` with public `VITE_*` vars only, sync to S3 (`assets/` immutable cache, `index.html` `no-cache`), invalidate CloudFront.
7. **Webhook Verification:** Confirm Razorpay Dashboard sends `payment.captured`, `payment.failed`, `refund.processed` to `https://api.farm2near.in/api/v1/payments/webhooks/razorpay`.

## Monitoring & Rollback

- **Health checks:** `/api/v1/health` (liveness) and `/api/v1/health/ready` (DB connectivity).
- **CloudWatch alarms:** 5xx error spike, p95 latency > 1s, RDS CPU/storage, unhealthy ECS tasks.
- **Rollback:** Re-deploy prior ECR image tag in ECS (< 2 minutes) and restore previous S3 version / CloudFront invalidation. Keep migrations backward-compatible (expand-then-contract).
