# Phase 4 — Live Driver Tracking: Platform Limitation Handoff

## What was built

Phase 4 implements foreground PWA geolocation tracking for delivery drivers. While a driver's status is `on_delivery`, the browser's `navigator.geolocation.watchPosition()` API streams their position to the `driver_locations` table at a throttled rate (one insert per ~12 seconds) to minimise battery drain and database load.

---

## ⚠️ Known Limitation: Foreground-Only Tracking

**Browser-based geolocation is paused when the tab or PWA is backgrounded or the phone screen is locked.**

This is a hard platform constraint — it is not a bug in this implementation.

### Affected scenarios:
| Scenario | Behaviour |
|---|---|
| PWA / browser tab is in the foreground | ✅ Location updates work normally |
| Phone screen locks / display off | ⏸ Updates pause immediately |
| Driver switches to another app | ⏸ Updates pause |
| Driver re-opens the app | ▶️ Updates resume automatically |
| Browser is closed | ❌ All tracking stops |

### Why this happens
The Web Geolocation API is a foreground-only browser API. When the page enters the background, the browser throttles or suspends JavaScript execution as part of its power management policy. This affects all major mobile browsers: Chrome for Android, Safari for iOS, Firefox for Android.

---

## Options for a future phase

If continuous background tracking is a product requirement (e.g. for courier-level accuracy), the following options should be evaluated — all require a larger scope decision:

1. **Native Android/iOS app** — Full access to background location services via the platform SDKs. Best accuracy, highest build cost.
2. **Progressive Web App with a Persistent Notification (Android only)** — An installed PWA can keep a Service Worker alive with a persistent notification and poll location there. Works on Android Chrome, **not supported on iOS Safari**.
3. **Capacitor / React Native wrapper** — Wraps the existing web app in a native shell with background geolocation plugins (e.g. `@capacitor-community/background-geolocation`). Middle-ground cost. Requires app store deployment.

**This is explicitly out of scope for Phase 4.** The current implementation is intentionally scoped to foreground PWA tracking and is fully transparent about the limitation to the delivery driver via in-app UI messaging.

---

## Client communication

Please communicate the following to stakeholders before shipping Phase 4:

> "Driver location tracking is active while the delivery app is open and in the foreground. If a driver locks their phone or switches to another app, GPS updates will pause until they return to the app. This is a known constraint of web-based tracking. A fully continuous tracking solution would require a native mobile app, which is a larger future phase."
