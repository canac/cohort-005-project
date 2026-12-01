# Web Push without a provider

Research for issue #6 (map #4, Student Notifications). Question: what does it take to send browser Web Push ourselves from this React Router 8 + Vite 7 + Drizzle/SQLite app?

Checked on 2026-12-01. Sources are listed at the end and cited inline as [n].

## Short answer

It is a small, well-trodden job. We need one static service worker file, one VAPID key pair in env vars, one `push_subscriptions` table, two small routes (subscribe, unsubscribe), and a server helper that calls `web-push` and deletes dead rows on 404/410. No provider, no Apple or Google account. Rough effort: **3 to 5 dev days** for a working, tested slice.

The hard part is reach, not code. On iPhone and iPad, Push only works after the Student adds Cadence to the Home Screen, which means we also need a web app manifest and an "add to Home Screen" nudge. Most iPhone Students will not have Push at all unless they do that step.

## How the pieces fit

1. The browser registers a service worker (`/sw.js`).
2. On a click, the page asks for permission and calls `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: <VAPID public key> })` [1].
3. The page POSTs the subscription (`endpoint`, `keys.p256dh`, `keys.auth`) to our server, which saves it against the Student.
4. To send, the server calls `webpush.sendNotification(subscription, payload, options)` [2]. The library signs with VAPID and encrypts the payload (`aes128gcm` by default) [2][3].
5. The push service (Google FCM, Mozilla autopush, Apple `*.push.apple.com`) wakes our service worker, which must call `showNotification()` [1][4].

## Service worker with Vite and React Router

- Put `sw.js` in `public/`. Vite serves `public/` at `/` in dev and copies it to the build "as-is", with no hashed name [5]. A stable URL is what we want for a service worker.
- Keep it at the root path. A worker's scope defaults to its own folder and cannot be wider unless the server sends a `Service-Worker-Allowed` header [6]. `/sw.js` gives scope `/` with no extra work.
- Write it as a plain classic script. Module workers (`type: "module"`) exist [6], but nothing here needs imports, and a plain file skips any bundling step.
- Register it from the client only, for example in a `useEffect` in `app/root.tsx` or in the settings page that holds the Push toggle. SSR is on (`react-router.config.ts`), so `navigator` must not be touched during render.
- Push needs a secure context. `localhost` counts, so dev works without HTTPS [1].
- React Router itself has nothing to configure. No plugin is needed.

The worker only needs two handlers:

- `push`: read `event.data.json()`, call `self.registration.showNotification(title, { body, data: { url } })` inside `event.waitUntil` [1].
- `notificationclick`: close the notification and open or focus `data.url`.

Optional: `pushsubscriptionchange`, which fires when the browser rotates or expires a subscription. The fix is to subscribe again and POST the new one [1]. Do not rely on it alone. The 404/410 cleanup below is the real safety net.

## VAPID keys

- Make one key pair, once, with `npx web-push generate-vapid-keys` or `webpush.generateVAPIDKeys()`. The README says to "create these keys once, store them and use them for all future messages" [2].
- Store as env vars, the same way `POSTMARK_SERVER_TOKEN` is read in `app/lib/mailer.server.ts`: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
- The public key goes to the client (pass it through a loader). The private key never leaves the server.
- `VAPID_SUBJECT` must be a real `mailto:` or `https:` URL. The README warns that a placeholder like `mailto:user@localhost` can make Apple reject sends with `403 BadJwtToken` [2].
- Rotating keys breaks every existing subscription, because each subscription is bound to the public key it was made with. Treat the keys as permanent.

## The `web-push` package

- Latest is **4.0.0**, published 2026-11-10 [7]. It needs Node 16 or newer [8].
- 4.0.0 moved the package to **ESM only** and class syntax [7]. This app is `"type": "module"`, so that is fine.
- It ships **no TypeScript types**, and `@types/web-push` is still at 3.6.4, written for v3 [8]. Expect to either use the v3 types and check them, or write a small `.d.ts` for the three functions we call.
- API we use [2]:
  - `setVapidDetails(subject, publicKey, privateKey)` once at startup.
  - `sendNotification(subscription, payload, { TTL, urgency, topic, timeout })`.
  - `TTL` is seconds the push service keeps the message if the device is offline. The library default is 4 weeks (`2419200`) [2][3]. Set it short for nudges (for example a day) so a stale nudge does not arrive a week later.
  - `urgency`: `very-low | low | normal | high` [2].
  - `topic`: up to 32 URL-safe chars. A newer message with the same topic replaces an undelivered older one [2]. Handy for "you have N new things" style Notifications.
- On a non-2xx reply it throws `WebPushError` with `statusCode`, `headers`, `body`, `endpoint` [3].
- Payload: push services must accept at least 4096 bytes [9]. Keep payloads small (title, body, URL, Notification id) and let the app load the rest.

## Storing subscriptions

One table, one row per browser per Student. A Student with a laptop and a phone has two rows.

| Column | Type | Why |
| --- | --- | --- |
| `id` | integer pk | |
| `userId` | integer, fk `users.id`, cascade delete | Students are the only recipients |
| `endpoint` | text, **unique** | The push URL. It is a secret capability URL [4], so never log it or send it to the client |
| `p256dh` | text | Encryption key from the subscription [1] |
| `auth` | text | Auth secret from the subscription [1] |
| `expirationTime` | integer, nullable | Often null [1] |
| `userAgent` | text, nullable | So a Student can see "Chrome on Mac" in settings |
| `createdAt` | integer | |
| `lastSuccessAt` | integer, nullable | Useful for spotting dead rows |
| `failureCount` | integer, default 0 | For non-410 errors that keep happening |

Upsert on `endpoint`: if a different Student logs in on the same browser, the row moves to them. Unsubscribe deletes by `endpoint`. Also delete a user's rows on logout, or the next person on a shared computer gets their Push.

Routes follow the existing `api.*` pattern in `app/routes.ts`: `api/push-subscriptions` (POST to save, DELETE to remove). They need the session user and CSRF care, since MDN calls out CSRF on subscription endpoints [4].

## Expired and dead subscriptions

Push service replies, per web.dev [9]:

- **201**: accepted.
- **404**: "the subscription is expired and can't be used". Delete the row.
- **410**: "no longer valid and should be removed from application server". Delete the row.
- **429**: rate limited. Respect `Retry-After`.
- **400**, **413**: our bug (bad header, payload too big). Log it, do not delete.

So the send helper is: for each of the Student's rows, send; on 404 or 410 delete; on other errors bump `failureCount`. Sends to one Student's devices can run in parallel.

Also: if the user turns off permission in the browser, we do not get told. The next send just fails with 404/410 and the cleanup handles it.

## Permission UX limits

- **Must be a click.** Firefox (since 72) only allows `Notification.requestPermission()` and `pushManager.subscribe()` inside a user gesture [10]. Safari requires "an explicit user gesture" too [11][12]. So: no prompt on page load, ever.
- **A block is forever.** If the Student clicks Block, the site "can't ask for permission again" [13]. Getting back means digging in browser settings.
- **So use a soft ask first.** web.dev recommends our own in-app prompt first, and only showing the real browser prompt after a yes [13]. A toggle in Settings plus a contextual ask (for example right after a Student finishes a lesson) fits this.
- **Every push must show a notification.** `userVisibleOnly: true` is required. Safari revokes the subscription if a push does not show something [11]. No silent background pushes.
- Chrome can also show a "quieter" permission prompt for sites with low accept rates [14], which is one more reason not to burn the prompt early.

## Browser support today

| Browser | Push works? | Notes |
| --- | --- | --- |
| Chrome, Edge (desktop and Android) | Yes | Baseline widely available since March 2023 [4] |
| Firefox (desktop and Android) | Yes | Click required to ask [10]. Has a quota on pushes that do not show a notification [4], which we never send anyway |
| Safari on macOS | Yes, Safari 16+ on Ventura and later | Standard Push API, no Apple Developer account needed [11] |
| Safari on iOS / iPadOS 16.4+ | **Only for Home Screen web apps** | "A web app that has been added to the Home Screen can request permission" [12] |
| Other iOS browsers | Same rule | They all add to the Home Screen through WebKit [12] |

What iOS needs, in detail [12]:

- A web app manifest with `display: "standalone"` or `"fullscreen"`. Without it, Add to Home Screen just makes a bookmark and Push never works. **This app has no manifest today**, so that is extra work (manifest file, icons, link tag in `root.tsx`).
- The Student must open Cadence from the Home Screen icon, then tap a button to allow Push.
- Feature-detect (`'PushManager' in window`) rather than sniffing the browser [12]. In regular iOS Safari tabs, Push simply is not there, so the UI should show "Add Cadence to your Home Screen to get Push" instead of a broken toggle.
- Badges (`navigator.setAppBadge`) also work in Home Screen apps [12]. A possible bonus for an unread Inbox count.
- EU: Apple planned to drop Home Screen web apps in the EU under the DMA, then reversed that and kept them in iOS 17.4 [15].

Declarative Web Push: Apple added a service-worker-free push format in iOS/iPadOS 18.4 (Home Screen apps) and macOS Safari 18.5 [16][17][18]. It is "backwards compatible with existing Web Push notifications" [16]. We do not need it, since the normal service worker path still works on Apple devices. Worth knowing so nobody thinks we must use it.

## Effort estimate

| Piece | Rough size |
| --- | --- |
| Schema + migration for `push_subscriptions` | 0.5 day |
| `sw.js` (push + click handlers) | 0.5 day |
| Subscribe/unsubscribe routes + client hook + Settings toggle with soft ask | 1 to 1.5 days |
| Server send helper with 404/410 cleanup, VAPID env setup, types for `web-push` | 0.5 to 1 day |
| Manifest + icons + iOS "add to Home Screen" hint | 0.5 to 1 day |
| Manual testing across Chrome, Firefox, macOS Safari, an iPhone | 0.5 to 1 day |

Total about **3 to 5 days**. Not included: what triggers a Notification, sending limits, quiet hours, and a job runner for time-based nudges. Those belong to other map tickets. Note that the app has no background job system today, so time-based nudges will need one whether we use Push or not.

## Main risks

1. **Low reach on iPhone.** Home Screen only means most iOS Students will never get Push. If many Students are on iPhone, Push alone will not move weekly active Students much, and the Inbox (and maybe email) must carry the load.
2. **One shot at the prompt.** A bad ask leads to a permanent block [13]. The soft-ask design matters as much as the code.
3. **`web-push` 4.0.0 is three weeks old** and ESM only, with no matching types [7][8]. Low risk, but pin the version and test it, or pin `3.6.7` if 4.0.0 gives trouble.
4. **Testing is manual.** Real delivery needs real browsers and a real iPhone. Unit tests can cover the send helper (mock `sendNotification`, assert rows get deleted on 410), but not delivery.
5. **Shared devices.** Subscriptions belong to a browser, not a login. Forgetting to clear them on logout sends one Student's Notifications to another.
6. **Key loss.** Losing or changing the VAPID private key silently kills every subscription. It needs to live in the same secret store as the Postmark token.

## Sources

1. MDN, Push API. https://developer.mozilla.org/en-US/docs/Web/API/Push_API
2. web-push README. https://github.com/web-push-libs/web-push
3. web-push 4.0.0 source, `src/web-push-error.js` and `src/web-push-lib.js`. https://unpkg.com/browse/web-push@4.0.0/src/
4. MDN, Push API (security note, Firefox quota, Baseline status). https://developer.mozilla.org/en-US/docs/Web/API/Push_API
5. Vite, Static Asset Handling, "The public Directory". https://vite.dev/guide/assets.html
6. MDN, `ServiceWorkerContainer.register()`. https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register
7. web-push v4.0.0 release notes. https://github.com/web-push-libs/web-push/releases/tag/v4.0.0
8. npm registry: `npm view web-push` (version 4.0.0, `engines.node >= 16`) and `npm view @types/web-push` (3.6.4).
9. web.dev, The Web Push Protocol. https://web.dev/articles/push-notifications-web-push-protocol
10. MDN, Firefox 72 release notes. https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/72
11. WebKit blog, Meet Web Push. https://webkit.org/blog/12945/meet-web-push/
12. WebKit blog, Web Push for Web Apps on iOS and iPadOS. https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
13. web.dev, Permission UX. https://web.dev/articles/push-notifications-permissions-ux
14. Chromium blog, Introducing quieter permission UI for notifications. https://blog.chromium.org/2020/01/introducing-quieter-permission-ui-for.html
15. Apple Developer, Update on apps distributed in the European Union. https://developer.apple.com/support/dma-and-apps-in-the-eu/
16. WebKit blog, Meet Declarative Web Push. https://webkit.org/blog/16535/meet-declarative-web-push/
17. WebKit blog, WebKit Features in Safari 18.4. https://webkit.org/blog/16574/webkit-features-in-safari-18-4/
18. WebKit blog, WebKit Features in Safari 18.5. https://webkit.org/blog/16923/webkit-features-in-safari-18-5/
