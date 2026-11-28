---
title: Marketing
last_verified: 2026-11-28
status: draft
---

# Marketing

## Folders

| Folder | Holds |
| --- | --- |
| `marketing/brand/` | Logo, colours, and `voice.md`, the file every piece of copy follows |
| `marketing/social/` | Channels, the posting calendar, and `drafts/` |
| `marketing/campaigns/<name>/` | `brief.md`, creatives, `results.md` |
| `marketing/store-listing/` | App Store and Play Store copy and screenshots |

Anything CI builds or deploys counts as code: a landing page lives in `engineering/src/`, even if marketing owns its copy.

## UTM convention

Every link in a campaign, post or ad carries UTM parameters, all lowercase, words joined with dashes:

| Parameter | Value | Example |
| --- | --- | --- |
| `utm_source` | Where the link appears | `instagram`, `newsletter`, `google` |
| `utm_medium` | The kind of channel | `social`, `email`, `cpc`, `referral` |
| `utm_campaign` | The campaign folder name | `spring-launch-2027` |
| `utm_content` | Which creative or post | `video-a`, `post-2027-03-04` |
| `utm_term` | Paid search keyword, if any | `shared-shopping-list` |

Example: `https://example.com/?utm_source=instagram&utm_medium=social&utm_campaign=spring-launch-2027&utm_content=video-a`

The `attribution` analytics kind reads these, so the campaign name in the link must match the folder name.
