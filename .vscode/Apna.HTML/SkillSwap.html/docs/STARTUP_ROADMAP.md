# SkillSwap startup blueprint

## Product direction

**Learn a skill. Teach a skill. Grow together.** Start with one supervised campus community, validate repeat learning, and expand later into separate Junior, Campus, and Pro communities. Credits are virtual learning points; they are not money and cannot be withdrawn or traded.

### Communities and safety boundaries

- **Junior:** school-age members; pending guardian and moderator review in the API starter. No open adult discovery or unrestricted private messaging.
- **Campus:** college community with institution moderation and report handling.
- **Pro:** adult professionals and advanced peer learning.
- Keep birth dates private. Minimize collected personal information; expose only profile fields needed for learning.
- Configure age eligibility and guardian requirements for the actual launch region before onboarding minors. A self-entered birth date is not age verification.

## Delivery stages

| Stage | Timing | Work | Exit evidence |
|---|---|---|---|
| College demo | Weeks 1–2 | Stabilize five core modules, run booking/wallet and responsive checks, deploy a demo | Working demo and documented known limits |
| Web MVP | Weeks 3–6 | PostgreSQL API, verified accounts, institution setup, secure shared wallet and bookings, moderation | Small adult-only or institution-supervised pilot approved by its owners |
| Mobile MVP | Weeks 7–10 | Expo app on the same API, login, discovery, sessions, wallet, push notification integration | Feature parity for core flows and device testing |
| Pilot and growth | Week 11 onward | Mentor verification, reminders, matching, progress, feedback, reliability and safety review | Repeat usage and safety measures meet agreed thresholds |

Dates are estimates. Do not expand to more age groups until safeguards and pilot results support it.

## Product roadmap

### Core platform

1. Individual accounts and privacy-aware profiles.
2. Skill marketplace with search, filters, and sorting.
3. Server-owned virtual-credit wallet and immutable ledger.
4. Atomic slot booking, cancellation/refund policy, completion, and one review per completed booking.
5. Learner/mentor dashboards, calendar, notifications, and administrative moderation.
6. AI Study Buddy for learning questions, with request limits, private API credentials, and age-appropriate instructions.

### Differentiating features (after MVP validation)

- **Smart matching:** recommend offers from a member's chosen interests, goals, level, and availability. Make matching explainable and allow users to edit interests.
- **Learning room:** select a video provider after privacy and safety review; provide screen sharing and notes with host controls and reporting.
- **Skill roadmaps:** ordered learning paths with milestones and progress tracking.
- **Certificates:** issue verifiable completion records only when path requirements are met; do not imply formal accreditation.
- **Learning community:** moderated group discussions and study matching. Keep junior spaces age-separated and supervised.
- **Mentor reputation:** combine completed sessions, learner reviews, and approved verification evidence; make moderation actions auditable.

## Data model

The starter schema is in `../server/sql/schema.sql`. It covers users, wallets, skill offers, slots, bookings, ledger entries, reviews, notifications, reports, mentor verification, institutions, learning paths/progress, certificates, and audit logs. Important invariants:

- A wallet is uniquely owned by one user; every new account receives 10 starter credits.
- Only the API changes balances. Every debit, earning, and refund is recorded in the ledger.
- Slot reservation, learner debit, booking row, and notifications commit in one database transaction.
- A partial unique index allows at most one active booking for a slot. Idempotency keys make client retries safe.
- A learner cannot book their own offer, book a past slot, exceed three active bookings, or overlap another active session.
- Completion and refund rules are checked by the server. A booking can receive at most one review.
- Birth dates and guardian contact details must never appear on public profiles or analytics exports.

## Revenue model to explore later

Keep initial peer-to-peer learning free. Research college subscriptions, institution dashboards, optional mentor tools, supervised expert workshops, and enterprise learning with pilot users. Do not add cash-out, credit trading, or payment flows to virtual credits. Review applicable privacy, tax, payment, consumer, and child-safety rules before monetized services.

## Pilot metrics

- Active students (define a weekly/monthly active window).
- Completed sessions and completion rate.
- Repeat learners and repeat bookings.
- Mentor satisfaction and learner satisfaction.
- Cancellation rate, split by timing and reason.
- Learning-path completion once paths ship.
- Reports, response time, and safety incidents (restricted staff access).

Downloads alone do not show whether learners return or learn successfully.

## Build order

1. Keep the current browser demo as a demo; do not use its local storage as a shared wallet.
2. Run the API and PostgreSQL starter locally; review schema and permissions.
3. Add email verification, recovery, and institution/guardian onboarding before real accounts.
4. Build integration and permission tests around concurrent booking, retries, refunds, role access, and ledger reconciliation.
5. Connect the website to authenticated APIs; replace demo profile switching and browser-only state.
6. Add delivery for session reminders and real-time updates with an opt-in preference model.
7. Add the mobile client against the same API, then a supervised pilot with support and rollback plans.
