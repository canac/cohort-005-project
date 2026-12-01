# Notification providers for Cadence: Knock, Novu, MagicBell, Courier, OneSignal

Question (GitHub issue #5): how do Knock, Novu, MagicBell, Courier and OneSignal compare for Cadence's Student Notifications?

Context: Cadence is a video course app. React 19 + React Router in framework mode with SSR, Drizzle on one SQLite file, and Postmark for transactional email. We want an in-app Inbox (bell with unread count) and browser Web Push. Email is a maybe. Recipients are Students only, a few thousand. Triggers are events plus time-based nudges.

Checked on 2026-12-01. Prices are quoted as seen that day. Only vendor docs, pricing pages, GitHub and npm were used. "Not confirmed" means no primary source said it.

Volume assumption for prices: 3,000 to 5,000 Students x 10 to 20 notifications a month = **30,000 to 100,000 notifications a month**. If a vendor bills each channel separately and every notification goes to both Inbox and Push, double it (up to 200,000).

## Knock

- **Inbox widget:** `@knocklabs/react` (v0.15.1, MIT) ships `NotificationFeedPopover`, `NotificationIconButton` and an Inbox component. Headless hooks exist (`useNotifications`, `useNotificationStore`, `usePreferences`). Styling: `--rnf-` CSS variables, or drop Knock's CSS and restyle the `rnf-` classes. [feed docs][knock-feed], [headless][knock-llms]
- **Web Push:** No first-party web push channel. Knock's own tutorial routes browser push through Firebase Cloud Messaging: you add a `firebase-messaging-sw.js` service worker, get an FCM token in the browser, and save it on the Knock user. Safari/iOS PWA notes: not covered by Knock. [knock-webpush]
- **Email / Postmark:** Yes. Knock sends through your own Postmark server API token. Delivery webhooks from Postmark feed back into Knock. Knock does not send email itself. [knock-postmark]
- **Self-hosting:** No. Closed source SaaS. The React SDK is MIT. Enterprise adds "dedicated infrastructure". [knock-pricing]
- **Data residency:** US only today. Knock's docs say "We expect to support EU data residency by the end of 2026." [knock-plans]
- **Preferences:** PreferenceSet per user covering channel types, workflow categories and single workflows, plus conditions. Hosted preference center, and a React guide plus `usePreferences` hook (no drop-in preference component in the React package; the docs walk you through building one). [knock-prefs], [knock-react-prefs]
- **Price:** Bills per **message** (one message, one user, one channel). Free: 10,000 messages/month. Starter: **$250/month** with 50,000 messages, then $0.005 each. Our 30k to 100k lands on **Starter, about $250 to $500/month** (up to about $1,000 if Inbox and Push both fire every time). Branding removal needs Starter. [knock-pricing]
- **SSR:** The Next.js quickstart marks the feed component `"use client"`. Production needs "enhanced security mode": a user token signed RS256 with a Knock signing key on your server, so we would mint it in a root loader. Realtime is a WebSocket (needs CSP entries). React Router SSR guidance: not confirmed. [knock-next], [knock-sec], [knock-feed]

## Novu

- **Inbox widget:** `@novu/react` (v3.21.0, ISC) ships `<Inbox />`, a bell, and a preferences view. Headless hooks: `useNotifications`, `useCounts`, `useNovu`. Styling via an `appearance` prop (`variables`, `elements`, `baseTheme`), plus render props for the bell, popover and each item. [novu-styling], [novu-headless]
- **Web Push:** Through a push provider: FCM, OneSignal, Pushpad, or a "Push Webhook" that calls your own HTTP endpoint (so we could keep the `web-push` lib and our own service worker). Novu ships no service worker. Safari/iOS PWA notes: not covered. [novu-push], [novu-llms]
- **Email / Postmark:** Yes. Postmark integration takes your server token and a verified sender. [novu-postmark]
- **Self-hosting:** Yes. Open core: MIT, except the `enterprise` folder under a commercial license. The pricing page lists "Self-hosted deployment" as Enterprise. The Community self-hosted edition has gaps: max 1 team member, no Inbox snooze, no branding removal, no email activity tracking, no MFA/RBAC/SSO. Needs MongoDB and Redis. [novu-readme], [novu-selfhost-vs-cloud], [novu-selfhost], [novu-pricing]
- **Data residency:** US and EU (Frankfurt) on all plans, picked at signup. Other regions are Enterprise. [novu-security], [novu-pricing]
- **Preferences:** Workflow channel defaults, per-subscriber per-workflow channel prefs, and global prefs. "Critical" workflows skip prefs. Topics exist for fan-out. Drop-in preferences UI inside Inbox, plus a `<Subscription />` component and hooks. [novu-prefs], [novu-llms]
- **Price:** Bills per **workflow run**. Subscribers are unlimited. Free: 10,000 runs, 5 workflows. Pro: **from $30/month**, 30,000 runs, then $1.20 per 1,000, 20 workflows. Team: from $250/month, 250,000 runs. One trigger with Inbox + Push steps should be one run, but the exact run definition is not confirmed. Estimate: **Pro, about $30 to $114/month**. Branding removal needs Pro. [novu-pricing]
- **SSR:** Next.js quickstart uses `"use client"`. Production uses HMAC: `HMAC-SHA256(secretKey, subscriberId)` computed on the server and passed as `subscriberHash` (easy in a loader, no network call). Realtime over WebSocket (EU uses `wss://eu.socket.novu.co`). Whether it touches `window` at import: not confirmed. [novu-next], [novu-prod]

## MagicBell

- **Inbox widget:** `@magicbell/react` (v1.14.0) ships `Inbox`, `FloatingInbox` (bell + panel), `WebPushButton`, `UserPreferences`, toasts. No headless hooks documented for web (`@magicbell/react-headless` is for React Native). Styling: CSS files, `--magicbell-*` CSS variables, class overrides, `unstyled`, custom item components. [mb-react]
- **Web Push:** First-class. You supply VAPID keys, the `WebPushButton` subscribes the browser, and your service worker must `importScripts('https://assets.magicbell.io/web-push-notifications/sw.js')` (default path `/sw.js`). Safari/iOS: their docs page does not cover it; a MagicBell blog post covers iOS home-screen web push. [mb-react], [mb-webpush], [mb-ios]
- **Email / Postmark:** No Postmark integration listed. Listed: SES, Mailgun, Ping Email, SMTP, SendGrid. Generic SMTP would likely work with Postmark's SMTP, but that is not confirmed by MagicBell. [mb-smtp]
- **Self-hosting:** No. Client SDKs are open source; the backend is not. Not confirmed beyond the absence of any self-host docs. [mb-github]
- **Data residency:** Not confirmed. The security page names no region and no EU option. [mb-security]
- **Preferences:** Per category, per channel. Topics for thread-level unsubscribe. Drop-in `UserPreferences` component. [mb-inapp], [mb-react]
- **Price:** Bills per **delivery**, each channel counted (100 in-app + 50 email = 150). Free: 1,000 deliveries. Startup: **$249/month**, 50,000 deliveries, then $0.0025 each. Estimate: **Startup, about $249 to $374/month** (about $624 at 200,000). [mb-pricing]
- **SSR:** Needs a user JWT (HS256, project secret, `user_external_id` or `user_email` claim) minted on the server. Some props default to `location.href`, so expect client-only rendering. Realtime transport: not confirmed. [mb-jwt], [mb-react]

## Courier

- **Inbox widget:** `@trycourier/courier-react` (v9.3.6, MIT) ships `CourierInbox` (inline or popup menu), toasts and a preferences component, plus `useCourier()` for custom UIs and render props to swap parts. Light/dark themes. [courier-react], [courier-custom]
- **Web Push:** No first-party web push. Options are FCM, OneSignal, or Pusher Beams in `web` mode. Their push guide targets mobile. Safari/iOS PWA notes: not covered. [courier-beams], [courier-llms]
- **Email / Postmark:** Yes. Connect with a Postmark server token; there is a guide titled "Keep your email provider and add Courier". [courier-postmark], [courier-llms]
- **Self-hosting:** No. Not offered anywhere in the docs or pricing. [courier-pricing]
- **Data residency:** Separate US and EU (Ireland) datacenters. Pricing lists EU Data Residency on Business (pay as you go) and up. [courier-eu], [courier-pricing]
- **Preferences:** Topics x channels, hosted page or embedded component, one-click unsubscribe headers. [courier-prefs]
- **Price:** Bills per **send** (one template to one recipient; extra channels do not add to the count). Developer: free, 10,000 sends. Business: **$0.005 per send, including the first 10,000**. Estimate: **about $150 to $500/month**, and Inbox + Push together does not double it. [courier-pricing]
- **SSR:** Needs a JWT, but it is minted by calling Courier's `POST /auth/issue-token` from the server (a network call, not local signing). Docs say "render client-side in Next.js", with a `"use client"` component and "no ssr: false needed". Realtime over WebSocket. [courier-auth], [courier-next], [courier-react], [courier-eu]

## OneSignal

- **Inbox widget:** **None for web.** OneSignal's docs say it "does not currently store the history of messages sent to each individual user" and tell you to build an activity feed yourself. In-app messages are mobile SDK banners and modals, not an inbox. [os-feed]
- **Web Push:** Its core product. `react-onesignal` (v3.5.6, MIT), plus `OneSignalSDKWorker.js` hosted on your origin. OneSignal handles VAPID. iOS/iPadOS 16.4+ only from a Home Screen web app with `display: standalone`; a Safari tab cannot ask. [os-react], [os-ios]
- **Email / Postmark:** OneSignal sends email itself, or through SendGrid, Mailgun or Mandrill. **No Postmark.** [os-email]
- **Self-hosting:** No. Closed SaaS. Web SDK is open source. [os-react]
- **Data residency:** Primary data centers in the EU (GCP europe-west4, Netherlands), with access from the US. No region choice found. [os-data], [os-rest]
- **Preferences:** No preference model or component. You build a preference center on Tags plus subscription status. [os-prefs]
- **Price:** Free: web push, max 10,000 subscribers per send. Growth: **from $19/month** plus $0.004 per web push subscriber. Estimate: **$0 to about $39/month**, but that buys Push only. [os-pricing]
- **SSR:** Their React/Next guide initializes in `useEffect` with a `typeof window` check inside a `"use client"` component, so client-only. Identity verification JWT is "coming soon" for the React wrapper (`login(externalId, jwt)` works today). [os-react], [os-idv]

## Comparison

| Vendor | Inbox widget | Web Push | Postmark reuse | Self-host | Prefs | Est. price for us | SSR notes |
|---|---|---|---|---|---|---|---|
| Knock | Yes, hooks + CSS vars | Via FCM only | Yes | No | Strong, no drop-in UI | $250 to $500 (Starter) | RS256 token in loader, WS, client component |
| Novu | Yes, hooks + `appearance` | Via FCM/OneSignal/Pushpad/webhook | Yes | Yes (open core, gaps) | Strong, drop-in UI | $30 to $114 (Pro) | HMAC in loader, WS, client component |
| MagicBell | Yes, CSS vars, no web hooks | First-class, own SW script | No (SMTP maybe) | No | Category x channel, drop-in UI | $249 to $374 (Startup) | HS256 JWT in loader, client-only |
| Courier | Yes, hooks + render props | Via FCM/OneSignal/Beams | Yes | No | Topics x channels, drop-in UI | $150 to $500 (Business) | JWT via API call, WS, client component |
| OneSignal | **None** | First-class | No | No | DIY on Tags | $0 to $39 (push only) | Client-only init |

## Strongest picks

1. **Novu.** Cheapest for our volume (Pro, roughly $30 to $114/month), reuses Postmark, EU region on every plan, drop-in Inbox and preferences, HMAC is a one-line server hash in a loader. The "Push Webhook" provider lets us keep standard Web Push with our own service worker. It is also the only one with a self-host exit, though the Community edition is limited and needs MongoDB + Redis, which is a lot next to one SQLite file.
2. **Courier**, if we want per-send billing that does not double when one event hits both Inbox and Push. Reuses Postmark and has an EU datacenter. Downsides: Web Push is only through a third party, and the token needs a server call to Courier.

MagicBell has the best built-in Web Push but cannot reuse Postmark directly and states no data region. Knock is polished but costs more, has no web push channel, and has no EU region yet. OneSignal fails the Inbox requirement.

**Versus building it ourselves:** A `notifications` table in SQLite (Student, kind, payload, created, read_at), a loader that returns the unread count for the bell, and a `push_subscriptions` table fed by the browser's `PushManager` are a small, SSR-friendly job. The `web-push` npm lib handles VAPID and payload encryption, and Postmark already sends email. The real work vendors save us is the scheduler for time-based nudges, preference rules, retries, and delivery logs. At a few thousand Students the vendor bill is small ($30 to $500/month), so the choice is about whether we want to own that workflow engine. Building keeps all data in one SQLite file with no third-party token, WebSocket or client-only widget. Buying (Novu) gets a working bell, prefs UI and nudges faster.

## Sources

[knock-pricing]: https://knock.app/pricing
[knock-plans]: https://docs.knock.app/manage-your-account/knock-plans
[knock-feed]: https://docs.knock.app/in-app-ui/react/feed
[knock-llms]: https://docs.knock.app/llms.txt
[knock-webpush]: https://docs.knock.app/tutorials/sending-web-push-notifications-with-fcm
[knock-postmark]: https://docs.knock.app/integrations/email/postmark
[knock-prefs]: https://docs.knock.app/concepts/preferences
[knock-react-prefs]: https://docs.knock.app/in-app-ui/react/preferences
[knock-next]: https://docs.knock.app/getting-started/quick-start/nextjs
[knock-sec]: https://docs.knock.app/in-app-ui/security-and-authentication
[novu-pricing]: https://novu.co/pricing
[novu-llms]: https://docs.novu.co/_llms/notify.txt
[novu-styling]: https://docs.novu.co/platform/inbox/configuration/styling
[novu-headless]: https://docs.novu.co/platform/inbox/headless-mode
[novu-push]: https://docs.novu.co/platform/integrations/push
[novu-postmark]: https://docs.novu.co/platform/integrations/email/postmark
[novu-readme]: https://github.com/novuhq/novu/blob/next/README.md
[novu-selfhost]: https://docs.novu.co/community/self-hosting-novu/overview
[novu-selfhost-vs-cloud]: https://docs.novu.co/community/self-hosted-and-novu-cloud
[novu-security]: https://docs.novu.co/platform/additional-resources/security
[novu-prefs]: https://docs.novu.co/platform/concepts/preferences
[novu-next]: https://docs.novu.co/platform/quickstart/nextjs
[novu-prod]: https://docs.novu.co/platform/inbox/prepare-for-production
[mb-pricing]: https://www.magicbell.com/pricing
[mb-react]: https://www.magicbell.com/docs/libraries/magicbell-react
[mb-webpush]: https://www.magicbell.com/docs/channels/web_push
[mb-ios]: https://www.magicbell.com/blog/how-to-set-up-ios-web-push-notifications
[mb-smtp]: https://www.magicbell.com/docs/channels/email/smtp
[mb-github]: https://github.com/magicbell
[mb-security]: https://www.magicbell.com/security
[mb-inapp]: https://www.magicbell.com/docs/channels/in_app
[mb-jwt]: https://www.magicbell.com/docs/api/authentication/user
[courier-pricing]: https://www.courier.com/pricing
[courier-llms]: https://www.courier.com/docs/llms.txt
[courier-react]: https://www.courier.com/docs/sdk-libraries/courier-react-web
[courier-custom]: https://www.courier.com/docs/in-app/customize-the-inbox
[courier-beams]: https://www.courier.com/docs/integrations/push/pusher-beams
[courier-postmark]: https://www.courier.com/docs/integrations/email/postmark
[courier-eu]: https://www.courier.com/docs/platform/workspaces/eu-datacenter
[courier-prefs]: https://www.courier.com/docs/guides/build-a-preference-center
[courier-auth]: https://www.courier.com/docs/in-app/authenticate-users
[courier-next]: https://www.courier.com/docs/guides/add-an-inbox-to-nextjs
[os-pricing]: https://onesignal.com/pricing
[os-feed]: https://documentation.onesignal.com/docs/en/create-an-activity-feed
[os-react]: https://documentation.onesignal.com/docs/en/react-js-setup
[os-ios]: https://documentation.onesignal.com/docs/en/web-push-for-ios
[os-email]: https://documentation.onesignal.com/docs/en/email-setup
[os-data]: https://documentation.onesignal.com/docs/en/data-questions
[os-rest]: https://documentation.onesignal.com/reference/rest-api-overview
[os-prefs]: https://documentation.onesignal.com/docs/en/preference-center
[os-idv]: https://documentation.onesignal.com/docs/en/identity-verification

- Knock: [pricing](https://knock.app/pricing), [plans and EU note](https://docs.knock.app/manage-your-account/knock-plans), [React feed](https://docs.knock.app/in-app-ui/react/feed), [docs index](https://docs.knock.app/llms.txt), [web push via FCM](https://docs.knock.app/tutorials/sending-web-push-notifications-with-fcm), [Postmark](https://docs.knock.app/integrations/email/postmark), [preferences](https://docs.knock.app/concepts/preferences), [React preferences guide](https://docs.knock.app/in-app-ui/react/preferences), [Next.js quickstart](https://docs.knock.app/getting-started/quick-start/nextjs), [security and auth](https://docs.knock.app/in-app-ui/security-and-authentication), [npm](https://www.npmjs.com/package/@knocklabs/react)
- Novu: [pricing](https://novu.co/pricing), [docs index](https://docs.novu.co/_llms/notify.txt), [styling](https://docs.novu.co/platform/inbox/configuration/styling), [headless](https://docs.novu.co/platform/inbox/headless-mode), [push](https://docs.novu.co/platform/integrations/push), [Postmark](https://docs.novu.co/platform/integrations/email/postmark), [README and license](https://github.com/novuhq/novu/blob/next/README.md), [self-hosting](https://docs.novu.co/community/self-hosting-novu/overview), [self-hosted vs cloud](https://docs.novu.co/community/self-hosted-and-novu-cloud), [security and regions](https://docs.novu.co/platform/additional-resources/security), [preferences](https://docs.novu.co/platform/concepts/preferences), [Next.js quickstart](https://docs.novu.co/platform/quickstart/nextjs), [prepare for production / HMAC](https://docs.novu.co/platform/inbox/prepare-for-production), [npm](https://www.npmjs.com/package/@novu/react)
- MagicBell: [pricing](https://www.magicbell.com/pricing), [React components](https://www.magicbell.com/docs/libraries/magicbell-react), [web push channel](https://www.magicbell.com/docs/channels/web_push), [iOS web push blog](https://www.magicbell.com/blog/how-to-set-up-ios-web-push-notifications), [SMTP](https://www.magicbell.com/docs/channels/email/smtp), [GitHub org](https://github.com/magicbell), [security](https://www.magicbell.com/security), [in-app channel](https://www.magicbell.com/docs/channels/in_app), [user JWT](https://www.magicbell.com/docs/api/authentication/user), [npm](https://www.npmjs.com/package/@magicbell/react)
- Courier: [pricing](https://www.courier.com/pricing), [docs index](https://www.courier.com/docs/llms.txt), [React SDK](https://www.courier.com/docs/sdk-libraries/courier-react-web), [customize inbox](https://www.courier.com/docs/in-app/customize-the-inbox), [Pusher Beams](https://www.courier.com/docs/integrations/push/pusher-beams), [Postmark](https://www.courier.com/docs/integrations/email/postmark), [EU datacenter](https://www.courier.com/docs/platform/workspaces/eu-datacenter), [preference center](https://www.courier.com/docs/guides/build-a-preference-center), [JWT auth](https://www.courier.com/docs/in-app/authenticate-users), [Next.js inbox](https://www.courier.com/docs/guides/add-an-inbox-to-nextjs), [npm](https://www.npmjs.com/package/@trycourier/courier-react)
- OneSignal: [pricing](https://onesignal.com/pricing), [activity feed](https://documentation.onesignal.com/docs/en/create-an-activity-feed), [React/Next setup](https://documentation.onesignal.com/docs/en/react-js-setup), [iOS web push](https://documentation.onesignal.com/docs/en/web-push-for-ios), [email setup](https://documentation.onesignal.com/docs/en/email-setup), [data FAQ](https://documentation.onesignal.com/docs/en/data-questions), [REST API overview](https://documentation.onesignal.com/reference/rest-api-overview), [preference center](https://documentation.onesignal.com/docs/en/preference-center), [identity verification](https://documentation.onesignal.com/docs/en/identity-verification), [npm](https://www.npmjs.com/package/react-onesignal)
