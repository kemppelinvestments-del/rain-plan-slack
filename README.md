# Rain Plan: a one-job Slack app

`/rainplan [town]` posts the next 12 hours of rain chances and the dry windows for outdoor work. Defaults to Jonesville, NC. Built for a campground, where mowing, site repairs and hookup fixes all wait on the weather.

- **Scope:** only `commands`. The reply is the slash command's own `in_channel` response, so no `chat:write`, no reading channels, no user data.
- **Endpoint:** `https://rain-plan-slack.vercel.app/api/rainplan` (Vercel Node function). It checks Slack's `v0` HMAC signature with the signing secret and rejects requests older than 5 minutes.
- **Data:** Open-Meteo geocoding + forecast (free, no key).
- **Manifest:** `manifest.yml` (name, description, color, slash command, scopes).

## Status

The endpoint is live. **The app has not been installed in a Slack workspace yet**: that needs a Slack developer sandbox account, then the signing secret set as `SLACK_SIGNING_SECRET` on Vercel. The page at the root shows a labeled preview of the reply, built from the live forecast. It is not a Slack screenshot.

## Install

1. api.slack.com/apps → Create New App → From a manifest → paste `manifest.yml`.
2. Basic Information → copy the Signing Secret → set `SLACK_SIGNING_SECRET` on the Vercel project → redeploy.
3. Install to the sandbox workspace, then run `/rainplan` or `/rainplan Elkin` in a channel.
