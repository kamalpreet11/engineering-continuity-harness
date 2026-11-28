---
name: gourd-campaign
description: "Use for marketing work: a campaign brief, social posts, ad copy, store listing text, or UTM links for a launch."
---

# Campaigns and social

1. Read `marketing/brand/voice.md` first. If it's still the empty template, ask the user to fill in the voice, or draft one for them to approve.
2. **Campaign:** create `marketing/campaigns/<name>/brief.md` from `.gourd/templates/campaign-brief.md`: goal, audience, message, channels, dates, budget, success metric.
3. **Links:** build every link with the UTM convention in `.gourd/guides/marketing.md`. List them in the brief.
4. **Posts:** draft in `marketing/social/drafts/<date>-<channel>-<slug>.md`, one post per file, in the brand voice and following `.gourd/guides/writing.md`.
5. **Humanize** every brief, post and listing with the **humanizer** skill before handing it back, then re-check it against `voice.md`: humanizer removes AI tells, the voice file decides how the brand sounds.
6. **Results:** after the campaign, add `results.md` to its folder with the numbers against the success metric.

Large media (raw video, design source files) goes in Git LFS or outside the repo, with a link.
