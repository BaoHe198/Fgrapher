# Fgrapher

Social-media-style booking & marketplace platform for the photography/videography industry.

## Coding agent và Local AI

Đọc `AGENTS.md` trước khi nhận task. Quy trình giao việc cho local worker, cách
chọn profile Daily/Heavy và mẫu prompt bắt buộc nằm tại
`docs/ops/local-ai-worker.md`. Local worker chỉ triển khai trong worktree riêng;
Claude chịu trách nhiệm chia task, review diff và validation cuối.

## Phạm vi MVP & Ràng buộc bắt buộc

> Phần này bằng tiếng Việt có chủ đích — giữ nguyên văn theo bản gốc
> `docs/guides/fgrapher-danh-gia-va-prompt-sua-doi.md` (23/08/2026) để không
> mất sắc thái khi liên quan tới luật. Đây là ràng buộc **override** mọi
> phần khác của file này khi có xung đột (ví dụ: Stack ghi "Payments: Stripe"
> ở dưới — điều đó mô tả code hiện có, không có nghĩa là đang bật; xem
> `BILLING_ENABLED` bên dưới). Toàn bộ quyết định pháp lý/kinh doanh trong
> mục này (tắt Stripe theo Hướng A) đã được xác nhận bởi chủ dự án.

### Bối cảnh

Fgrapher là nền tảng TMĐT trung gian kết nối khách hàng với nhà cung cấp
dịch vụ nhiếp ảnh. Thị trường: **toàn quốc Việt Nam**. Chưa có người dùng
thật. Đang thu hẹp phạm vi về MVP theo kế hoạch trong
`docs/guides/fgrapher-danh-gia-va-prompt-sua-doi.md`.

### Trong phạm vi MVP

Vai trò: `CUSTOMER`, `PHOTOGRAPHER`, `VIDEOGRAPHER`, `MAKEUP_ARTIST`,
`MODEL`, `STUDIO`, `COSTUME_SHOP`, `ADMIN`.
Tính năng: hồ sơ + portfolio, tìm kiếm toàn quốc theo tỉnh, lịch + đặt
lịch, nhắn tin, đánh giá, thông báo, quản trị, tuân thủ dữ liệu cá nhân.

### Ngoài phạm vi MVP (ẩn sau feature flag, KHÔNG xóa code)

- `CAMERA_SHOP` và toàn bộ marketplace bán/cho thuê gear (`Product`,
  `Order`, `Cart`, checkout, `/shop`)
- Mạng xã hội (`Post`, `Like`, `Comment`, `Follow`)
- Mọi thanh toán trực tuyến, kể cả thuê bao
- Giao ảnh/video cho khách qua nền tảng

### Ràng buộc bắt buộc

1. **Stripe KHÔNG dùng được**: Stripe không mở tài khoản cho doanh nghiệp
   đăng ký tại Việt Nam. Không viết thêm code Stripe. Code Stripe hiện có
   giữ lại nhưng vô hiệu hóa sau feature flag (`BILLING_ENABLED=false`).
2. ~~Không tích hợp bất kỳ cổng thanh toán nào ở giai đoạn này.~~
   **[Cập nhật 07/09/2026, quyết định của chủ dự án, ghi đè câu gốc ở
   trên]** MoMo, ZaloPay, và chuyển khoản ngân hàng (xác nhận thủ công
   qua `/admin/payments`) đã được xây dựng — xem `src/services/
payments.ts`, `src/lib/payments/momo.ts`, `src/lib/payments/zalopay.ts`, `src/lib/
bank-transfer.ts`. Mỗi cổng nằm sau feature flag riêng
   (`MOMO_ENABLED`/`ZALOPAY_ENABLED`/`BANK_TRANSFER_ENABLED`, mặc định
   `false`) — chỉ bật khi thật sự sẵn sàng thu phí, không cần deploy lại
   code. Ràng buộc #1 (cấm Stripe) không đổi. Khi mọi flag đều tắt, gán
   gói thủ công qua trang admin (`assignManualPlan`) vẫn là phương án dự
   phòng như trước.
3. **KHÔNG** có danh mục hoặc nhãn nội dung nude/sexy/boudoir. Không
   thêm vào `ProfileCategory`. Đây là yêu cầu pháp lý.
4. Mọi tài khoản phải từ 18 tuổi. Áp dụng cho **mọi** vai trò, không
   riêng `MODEL`.
5. Provider phải qua xác minh danh tính trước khi hồ sơ được công khai —
   áp dụng cho **mọi** vai trò provider, không riêng `MODEL`.
6. Đồng ý xử lý dữ liệu cá nhân phải tách riêng từng mục đích, lưu bằng
   chứng có timestamp + phiên bản chính sách + IP. Cấm checkbox gộp, cấm
   tick sẵn.
7. Ảnh giấy tờ tùy thân lưu ở thư mục riêng không công khai, mọi lượt
   truy cập ghi `AuditLog`, tự xóa sau 90 ngày.
8. Ảnh portfolio phải qua kiểm duyệt trước khi hiển thị công khai.
9. Không hardcode danh sách tỉnh/thành trong code hay component.
10. Toàn bộ giao diện tiếng Việt. Tiền VND định dạng `"1.500.000₫"`.
    Ngày `dd/MM/yyyy`. Múi giờ `Asia/Ho_Chi_Minh`.

**Về pháp lý**: các con số luật (122/2025, 91/2025, NĐ 356/2025, Điều 32
BLDS 2015) trích từ tài liệu nguồn, **chưa được luật sư xác nhận**. Code
tuân thủ trong repo này là hạ tầng sẵn sàng theo đặc tả kỹ thuật, không
phải sự đảm bảo tuân thủ pháp luật thật — xem `docs/MVP_SCOPE.md` và
Phần C của tài liệu nguồn cho danh sách việc cần luật sư/nhân sự thật.

### Nguyên tắc sửa code (mở rộng phần Rules ở cuối file)

- Ưu tiên tận dụng code hiện có. Chỉ đề xuất viết lại module khi thực sự
  cần, và phải giải thích lý do trước khi làm.
- Mọi migration phải reversible, đặt tên rõ nghĩa.
- Sau mỗi thay đổi schema, cập nhật `docs/` tương ứng.

## Stack

- **Framework:** Next.js 14+ (App Router, `src/` directory)
- **Language:** TypeScript (strict mode)
- **Database:** PostgreSQL hosted on Supabase, managed via Prisma ORM (`DATABASE_URL` = pooled connection, `DIRECT_URL` = direct connection for migrations)
- **Auth:** NextAuth.js v5 (credentials + OAuth), backed by the Supabase Postgres database via the Prisma adapter
- **Supabase client:** `@supabase/supabase-js` + `@supabase/ssr` are installed for any Supabase-specific features (storage, realtime) used outside of Prisma's ORM layer
- **Styling:** Tailwind CSS + shadcn/ui, `next-themes` for dark mode
- **i18n:** `next-intl`, EN/VI, cookie-based (no `[locale]` URL segment — see `src/i18n/`)
- **Storage:** Cloudinary (images/videos)
- **Payments:** Stripe (subscriptions + Connect)
- **Real-time:** Socket.io (messaging)
- **Deploy:** Vercel

## Architecture

### Folder structure

```
src/
  app/
    (auth)/           # login, register, forgot-password
    (dashboard)/      # role-based dashboard, settings, billing
    (public)/         # public profiles, search, explore, feed
    api/              # API route handlers
      auth/
      users/
      profiles/
      bookings/
      products/
      messages/
      webhooks/
    layout.tsx
    page.tsx
  components/
    ui/               # shadcn/ui primitives (Button, Card, Dialog...)
    layout/           # Header, Footer, Sidebar, MobileNav, WebNav
    brand/            # LogoMark, LogoFull
    sections/         # page-section components (HeroSearch, ...)
    forms/            # reusable form components
    cards/            # ProfileCard, ArtistCard, PostCard, ProductCard, BookingCard
    modals/           # booking modal, upload modal, confirm modal
  lib/
    db.ts             # Prisma client singleton
    auth.ts           # NextAuth config
    auth-helpers.ts   # requireAuth / requireRole / subscription guards
    utils.ts          # general utilities
    features.ts       # feature flags
    constants/        # app-wide constants, enums, plans
    validations/      # Zod schemas per domain
    account/          # sign-up/verification helpers, auth error codes, usernames
    email/            # sending (index.ts), transport, templates
    errors/           # English error → translation-key maps
    media/            # Cloudinary, media kinds/variants, image compression/crop
    notifications/    # notification policy and deep links
    payments/         # MoMo, ZaloPay, bank transfer, Stripe (flag-gated), free plan
    privacy/          # cookie consent, profile privacy
    search/           # search/filter URL params, browse filters
    vietnam/          # Vietnam time zone dates, accent folding, names, phone
  i18n/               # next-intl routing/request config + locale server action
  messages/           # en.json / vi.json translation catalogs
  hooks/              # custom React hooks
  types/              # shared TypeScript types/interfaces
  services/           # server-side business logic (booking, payment, search)
  proxy.ts            # locale-detection middleware (Next.js 16 "proxy" convention)
prisma/
  schema.prisma
  migrations/
  seed.ts
docs/
  design-reference/   # Claude Design export + extracted design-tokens.md
  guides/             # historical plans/prompts; phases/ holds the Phase 0-13 guides
  ops/                # production runbooks (email, moderation, checklists)
  reviews/            # dated audits and QA reports (history, not current state)
```

### User roles (critical domain concept)

One user can hold MULTIPLE roles at the data-model level (`UserRole` is a
join table, CUSTOMER + a provider role always coexist). **As of this MVP
scope decision, self-service is capped to at most one active PAID/provider
role per account at a time** (`PAID_ROLES`: PHOTOGRAPHER, VIDEOGRAPHER,
MAKEUP_ARTIST, STUDIO, CAMERA_SHOP, MODEL) — registration only lets you pick
one, and `/dashboard/settings/roles` hides "add another role" entirely once
the account holds one. Enforced both client-side and server-side
(`/api/auth/register`, `/api/users/roles`).
**Only an admin changes a provider role** (project owner, 18/12/2026) —
verified or not. A customer-only account can still add its first provider
role itself; after that the roles page just shows the role and points to
`/contact`. The user routes refuse (403, `admin_only`): removing a role
(`DELETE /api/users/roles/[role]`), adding a different one
(`POST /api/users/roles`), and new `RoleChangeRequest`s
(`POST /api/users/role-change-requests`). The admin changes it with "Đổi
vai trò" on `/admin/users/[id]` (logged as an `AdminAction`); requests
sent before the rule changed stay reviewable at
`/admin/role-change-requests`. Both run the one `changeProviderRole` in
`services/role-change-requests.ts` (old role's identity documents, open
offers, profile and row deleted; new role active, empty, unverified), which
refuses while the account still has upcoming bookings as the provider of
the old role — PENDING or CONFIRMED and not started, crew-hire child
bookings included (`upcomingProviderBookingsWhere` in
`lib/booking-window.ts`); the admin sees the count and has them finished
or cancelled first. CUSTOMER is unaffected and always coexists. This keeps
launch simpler
(dashboard, billing, verification all assume a single active provider
identity for now) — revisit if multi-role providers become a real need
post-launch. Roles determine UI visibility, permissions, and billing:

| Role          | Paid          | Can upload | Can sell/book         | Profile type            |
| ------------- | ------------- | ---------- | --------------------- | ----------------------- |
| PHOTOGRAPHER  | Yes (monthly) | Yes        | Bookings + equipment  | Portfolio + services    |
| VIDEOGRAPHER  | Yes (monthly) | Yes        | Bookings + equipment  | Portfolio + services    |
| MAKEUP_ARTIST | Yes (monthly) | Yes        | Receives bookings     | Portfolio + services    |
| STUDIO        | Yes (monthly) | Yes        | Bookings + equipment  | Location + amenities    |
| CAMERA_SHOP   | Yes (monthly) | Yes        | Sells/rents equipment | Shop + product listings |
| COSTUME_SHOP  | Yes (monthly) | Yes        | Rents via messaging   | Costume catalogue only  |
| CUSTOMER      | No (free)     | No         | Books/purchases only  | Minimal profile         |

**Chợ F (marketplace) sells and rents PHOTO/VIDEO EQUIPMENT only** (project
owner, 21/09/2026). `SELLER_ROLES` — who may list there — is therefore
`CAMERA_SHOP`, `PHOTOGRAPHER`, `VIDEOGRAPHER`, `STUDIO`: everyone who owns
gear, not only shops. Do not re-add costume categories to
`validations/product.ts`.

**`COSTUME_SHOP` is a catalogue-plus-chat role** (project owner, 22/09/2026).
Its public profile has exactly one tab, Trang phục: the outfits it rents, each
with a photo, a daily price and a deposit. No portfolio tab, no service
packages, no calendar and no booking — the visitor picks an outfit and presses
"Nhắn tin để thuê", which opens the conversation with the message prefilled,
and the dates, price and deposit are agreed in the chat. It is therefore NOT
in `PROVIDER_ROLES` or `BOOKABLE_ROLES_BY_ROLE`, but IS in `PORTFOLIO_ROLES`,
because every outfit photo is a `ProfileMedia` row and that is what puts it
through the portfolio moderation queue. `SHOP_ROLES` is a third, smaller set:
the roles that trade under a business name and so get a shop-name field.

### API conventions

- All API routes in `src/app/api/[domain]/route.ts`
- Use Next.js Route Handlers (GET, POST, PUT, DELETE exports)
- Validate input with Zod before processing
- Return consistent JSON shape: `{ data, error, message }`
- Auth check with `requireAuth()` (from `src/lib/auth-helpers.ts`) at top of every protected route — wraps NextAuth v5's `auth()`
- A Server Component page that reads private data for its first render (instead of a Client Component fetching after load) checks for itself first: `sessionForPage()`, or `adminSessionForPage()` under `/admin`, and renders nothing on `null` — it must not rely on the layout's check. It reads through the same service function the API route uses and hands the result to the client as `asApiJson(...)`, so both paths show a viewer the same thing
- Role check with `requireRole(userId, 'PHOTOGRAPHER')` helper; paid-role checks via `requireActiveSubscription(userId, role)` / `requirePaidRole(userId)`
- Paginate lists: `?page=1&limit=20`, return `{ data, total, page, totalPages }`
- HTTP status: 200 success, 201 created, 400 bad request, 401 unauth, 403 forbidden, 404 not found, 500 server error

### Database conventions

- Prisma models use PascalCase: `User`, `BookingRequest`
- Fields use camelCase: `firstName`, `createdAt`
- Every table has: `id` (cuid), `createdAt`, `updatedAt`
- Soft delete with `deletedAt: DateTime?` — never hard delete user data
- Relations use descriptive names: `booking.customer`, `booking.provider`
- Enums defined in Prisma schema, re-exported as TypeScript types
- Always run `npx prisma generate` after schema changes
- Always create a migration: `npx prisma migrate dev --name descriptive_name`

### Component conventions

- Use shadcn/ui as base — install components via `npx shadcn@latest add [component]`
- Functional components only, named exports
- Props interface defined above component: `interface ProfileCardProps { ... }`
- Client components: `"use client"` only when state/effects/handlers are needed
- Server components by default — fetch data at the component level
- Form state with `react-hook-form` + `zodResolver`
- Loading states: use `Skeleton` component from shadcn/ui
- Error states: show inline error message, never silent failure
- The page's main image (the largest thing on its first screen): `<FgImage
priority>`, or `loading="eager" fetchPriority="high"` on a bare
  `next/image`. Not next/image's own `priority` — since Next 16 that only adds
  a preload link with no fetch priority, and the photo queued behind scripts.
- An uploaded photo is stored at the size it was uploaded, so it is never
  drawn from its stored URL. Through `<FgImage>` the optimiser resizes it.
  Outside the optimiser use `<CloudinaryImage src={url} sizes="…">`
  (`components/ui/cloudinary-image.tsx`): the browser picks one of four stock
  widths, and `sizes` must state the slot's real width or the photo arrives
  soft or oversized. A plain `<img>` only with a sized address
  (`buildMediaVariants(url).thumbnail`, `buildSquareThumbUrl` for a map
  marker). `src/lib/__tests__/image-delivery.test.ts` holds all of this.
- A map, or anything as heavy, that sits far down a page starts when the
  visitor scrolls near it (`useNearViewport()` in `hooks/`), not with the
  page: see the two `*-map-lazy.tsx` wrappers.
- Code that only a signed-in visitor can reach (chat popup, bell, cart
  drawer) is loaded with `next/dynamic` where it is rendered, not imported at
  the top of a component every visitor downloads. Browser code never imports
  `@sentry/nextjs` directly; it calls `reportError()` from
  `lib/sentry-client.ts`, which loads the SDK after the page is idle.
  `src/lib/__tests__/first-load.test.ts` holds both lines.
- Translations in a Client Component: name the namespace as a plain string,
  `useTranslations("publicPages.browse")` — never with no argument or a
  computed one. The browser is sent only the namespaces client code asks for,
  per area of the app (`src/i18n/client-message-scopes.generated.ts`, written
  by `scripts/gen-client-message-scopes.mjs` from the source; each area's
  `layout.tsx` wraps its pages in `<ScopedMessages>`). After adding or moving
  such a call run `pnpm i18n:scopes` and commit the file. `pnpm dev` and
  `pnpm build` run it too, and `pnpm test` fails while it is stale — a stale
  file shows the raw key on screen instead of the text.
- File naming: `kebab-case.tsx` for components, `camelCase.ts` for utilities

### TypeScript conventions

- Strict mode enabled, no `any` — use `unknown` then narrow
- Prefer interfaces over types for object shapes
- Use Zod schemas as single source of truth, infer types: `type User = z.infer<typeof userSchema>`
- Enum values from Prisma, don't duplicate
- Utility types in `src/types/`

### Styling conventions

- Tailwind utility classes, no custom CSS files
- Use `cn()` helper (from `lib/utils.ts`) for conditional classes
- Design tokens: brand palette/type scale/component patterns documented in `docs/design-reference/design-tokens.md` (extracted from the Claude design export at `docs/design-reference/Fgrapher Web UI Kit.html`), wired into `src/app/globals.css` as of phase-1 Step 1. Brand color/typography utilities use compound names to avoid colliding with shadcn's own tokens — e.g. `bg-bg-surface`, `text-text-primary`, `text-heading-md`; see the "Implementation" section at the bottom of `design-tokens.md` for the exact mapping. shadcn's own component primitives (`src/components/ui/*`) are being incrementally rebuilt against these brand tokens (Button/Badge/Card done; still shadcn-default elsewhere)
- Responsive: mobile-first (`base` → `sm` → `md` → `lg`)
- Dark mode: support via `class` strategy (Tailwind + next-themes)
- Spacing scale: stick to Tailwind defaults (4, 8, 12, 16, 20, 24...)
- Max content width: `max-w-7xl` for pages, `max-w-2xl` for forms

## Commands

```bash
# Dev
pnpm dev                          # start dev server (port 3000)
pnpm build                        # production build
pnpm lint                         # ESLint
pnpm format                       # Prettier
pnpm i18n:scopes                  # regenerate which translations each area sends to the browser

# Database
pnpm db:generate                  # prisma generate
pnpm db:migrate:dev               # prisma migrate dev (local only, guarded — see scripts/check-db-safety.mjs)
pnpm db:migrate:deploy            # prisma migrate deploy (used by CI against staging/production)
pnpm db:push                      # prisma db push (no migration)
pnpm db:seed                      # prisma db seed
pnpm db:studio                    # prisma studio (GUI)
pnpm db:reset                     # reset + seed

# Testing
pnpm typecheck                    # tsc --noEmit
pnpm test                         # unit tests (node:test via tsx, no extra dep)
pnpm test:e2e                     # playwright
```

## Environment

Required env vars — see `.env.example` for full list:

- `DATABASE_URL` — Supabase pooled Postgres connection string (used by the app + `prisma migrate`)
- `DIRECT_URL` — Supabase direct (non-pooled) Postgres connection string, used by Prisma Migrate
- `NEXTAUTH_SECRET` — random 32+ char string
- `NEXTAUTH_URL` — `http://localhost:3000` in dev
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — OAuth
- `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET`
- `STRIPE_SECRET_KEY` / `STRIPE_PUBLISHABLE_KEY` / `STRIPE_WEBHOOK_SECRET`

Note: the Prisma CLI only auto-loads `.env`, not `.env.local`. Keep `DATABASE_URL`/`DIRECT_URL` duplicated in both — `.env` for `prisma generate`/`prisma migrate`, `.env.local` for the Next.js app at runtime. Both are gitignored.

### Database environments

Three separate Supabase projects, one database each — no environment shares a database with another:

| Environment                                                        | Database                                                                                                                                                          | Where configured                                                                           |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Local dev                                                          | `fgrapher-dev` (Supabase)                                                                                                                                         | `.env` + `.env.local` (gitignored, on-disk only)                                           |
| Vercel Preview (every branch/PR deploy)                            | `fgrapher-dev` (same as local — reused rather than a 4th project, since preview data staying messy/shared with local dev is an acceptable tradeoff at this scale) | Vercel dashboard/CLI, `DATABASE_URL`/`DIRECT_URL` scoped to the **Preview** environment    |
| Vercel Production (`fgrapher.vercel.app` / eventual custom domain) | `fgrapher-prod` (Supabase)                                                                                                                                        | Vercel dashboard/CLI, `DATABASE_URL`/`DIRECT_URL` scoped to the **Production** environment |

Supabase's pooled-connection hostname (`aws-0-<region>.pooler.supabase.com`) is shared infrastructure across every project in a region — dev and prod resolve to the _same host_. The actual project identity lives in the connection string's username (`postgres.<project-ref>`), not the host. `scripts/check-db-safety.mjs` checks the ref, and `pnpm db:reset`/`pnpm db:push` refuse to run against anything not on its explicit allow-list (currently just the dev ref) — see the script for how to extend it if a case genuinely needs to.

**Migration rule: migrations go dev → preview → production, never straight to production.** Run `prisma migrate dev` locally against the dev database first, verify it on a Preview deployment (which shares that same dev database, so this is really just "verify against dev before touching prod"), and only then run `prisma migrate deploy` against production — manually, deliberately, never as part of routine `db:push`/`db:reset` usage, which are dev-only by the guard above.

## Current phase

Phase 12, part 1 of 2 — Admin panel (see `docs/guides/phases/phase-12-admin-launch.md`).
ADMIN role (`requireAdmin()` + `scripts/make-admin.ts`), a distinct `(admin)`
route group (dark top bar, its own sidebar), an overview dashboard (user/
subscription/booking/GMV metrics, health indicators, recent activity — no
charts, same reasoning as Phase 9's shop-analytics deferral), user management
(search/filter, detail page with suspend/verify/soft-delete, all actions logged
to a new `AdminAction` audit table), and a moderation queue for Phase 10's
`Report` model. All 12 phases' _code_ is now built — Phases 0-11 (foundation,
landing page, auth, dashboard, public profiles, browse & search, booking flow,
payments, messaging, marketplace, reviews, polish) plus this admin panel.

**What's deliberately NOT done, and can't be done from here — Phase 12's
Steps 6-8 (production deployment, launch checklist, post-launch ops):** these
aren't code, they're actions in external systems this environment has no
access to — a production Supabase project, a Vercel account/domain, Stripe's
business verification for live mode, a verified Resend sending domain, a
Sentry project, uptime monitoring. No amount of further autonomous coding
closes this gap; it needs a human with those accounts. See
`docs/guides/phases/phase-12-admin-launch.md` Steps 6-8 for the literal checklist
(env vars to set, DNS records, Stripe live-mode setup, cron config, monitoring)
when that time comes — nothing here has abbreviated it.

**Everything that _is_ code-complete but genuinely untested end-to-end**,
because every external integration in this build was developed against
services with no live credentials in this sandboxed environment:

- **Stripe** (Phase 7 subscriptions + Phase 9 marketplace): checkout, the
  5-event webhook, Customer Portal — type-checked against the real installed
  SDK (v22; note it moved `current_period_start/end` onto SubscriptionItems,
  which the code follows, not the older guide assumption), not-configured
  error paths verified non-fatal, but no real payment has ever round-tripped.
  Needs `STRIPE_SECRET_KEY` + `stripe listen` (`scripts/stripe-setup.ts`
  creates the Products/Prices first). Stripe Connect (splitting marketplace
  payouts to individual shops) was never attempted — payments settle to the
  platform account for now.
- **Cloudinary**: uploads no-op gracefully; `next.config.ts` now has the
  `remotePatterns` a real Cloudinary image would need, but that was only
  caught in Phase 11 because no image had ever actually round-tripped through
  next/image's optimizer here — worth double-checking image rendering
  specifically once real credentials land, not just assuming it works because
  the no-op path was clean.
- **Resend**: emails no-op gracefully (every email template in the app is
  written and will send the moment `RESEND_API_KEY` is set — none have been
  visually proofed in an actual inbox).
- **Pusher/Socket.io**: never attempted — Phase 8 messaging and the
  notification bell both use polling instead (chat panel every 4s while open,
  unread badges every 20s/30s). This is a deliberate architecture choice, not
  a stub — swapping in real-time delivery later means adding a transport
  layer, not rewriting the polling call sites.
- **Redis/Upstash**: no caching layer exists; Phase 11 skipped it entirely.

**Email verification is live for credential signups** (see
`docs/ops/email-verification.md`): registration no longer sets
`emailVerified`, and `lib/auth.ts`'s `authorize()` refuses to sign in until
the emailed link is clicked. OAuth is unaffected. Seed accounts are created
already-verified. All transactional email goes through a database-backed
outbox with a retry cron — `docs/ops/email-outbox.md`, including the
residual risk that a queued credential-bearing body is readable until it's
delivered.

seed.ts creates a synthetic ACTIVE Subscription (no real Stripe IDs) for every
paid-role seed account, plus one seeded `admin@test.com` (password `Test1234!`,
same as every other seed account) for exercising `/admin` locally — keep both
in mind when adding new seed users with paid or admin roles.

**Not a bug — do not chase it again (re-verified 24/09/2026).** An earlier
note here said the Follow/Save/Share buttons on `/profile/[username]` don't
respond to clicks when logged in (Phase 4 commit). All three work: Follow
flips to "Đang theo dõi" and bumps the count, Save flips to "Bỏ lưu", Share
opens its copy-link / Facebook / QR menu. What had been observed is an
automation artifact: a CDP-driven tab can get into a state where _trusted_
mouse input stops reaching the page entirely — not one `pointerdown` arrives
even on a capture listener on `window`, on any element, anywhere — while
`element.click()` from script still works and the DOM shows nothing covering
the target. Opening a fresh tab in the same context clears it at once. If
clicks "do nothing" during browser testing, check for that first: add a
capture `pointerdown` listener on `window`, click, and if nothing is logged,
the input is being lost before the page — switch tabs, don't debug the app.

## Rules

- Never commit `.env` or `.env.local`
- Never use `console.log` in production code — use a logger or remove
- Never skip error handling in API routes
- Never use inline styles — Tailwind only
- Always add loading and error states to async UI
- Always validate user input server-side (even if validated client-side)
- Always check subscription status before granting paid-role features
- Customer role must never see upload/sell UI elements
- Prefer Server Components — only add `"use client"` when truly needed
- Commit messages: `type(scope): description` — e.g. `feat(auth): add Google OAuth provider`

## Working with the project owner

Set by the owner, 12/09/2026. These govern when to stop and ask, not what to build.

- **Don't ask permission to run things.** Commands, test suites, builds,
  throwaway scripts, browser measurements, local commits — just run them and
  keep going. Being interrupted costs the owner more than a wrong command does.
- **Do ask about solution direction.** Which approach to take, whether to accept
  a scope that changes behaviour, a trade-off with real consequences — those are
  the owner's call. Ask them _after_ finishing everything that doesn't depend on
  the answer, not instead of working.
- **"Don't ask" is not "don't tell".** Still report what was run, what was
  measured, and what failed.
- **Write the closing summary for a non-coder**, in Vietnamese: what changed and
  why it matters, not the mechanics. Technical detail belongs in commit messages
  and code comments, which are English as usual.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
