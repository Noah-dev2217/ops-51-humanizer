# Calibration Set — Human Sample Collection Guide

You need to fill in 20 `text` fields in `calibration_set.json`. The 30 AI + borderline samples are done. This guide walks you through the 20 that need real human content.

## Breakdown

| Source type | Count | Difficulty |
|---|---|---|
| Reddit (public) | 4 | Easy — direct browsing |
| LinkedIn (public) | 4 | Medium — search + your network |
| Team-private (outreach) | 4 | Easy — ask Jon/Julia/Robert |
| Team-private (Facebook) | 4 | Easy — your/team feeds |
| Team-private (email) | 4 | Easy — sent folders |

Total realistic time: **60-75 minutes** if you batch the Reddit pulls.

---

## 1. Reddit human samples (4) — 20 minutes

Web search isn't surfacing Reddit threads well, but direct browsing works fine. Go to these URLs and grab the top-rated comments that match the criteria.

### Recommended subreddit URLs (sorted by "top" / "all time" or "year")

- https://www.reddit.com/r/copywriting/top/?t=year
- https://www.reddit.com/r/marketing/top/?t=year
- https://www.reddit.com/r/Entrepreneur/top/?t=year
- https://www.reddit.com/r/sales/top/?t=year

### What to look for in each comment

Pick comments that have **at least 3 of these**:
- Contractions (don't, won't, can't)
- Sentence fragments
- A strong opinion or specific number/example
- Casual lowercasing or mild typos
- Personal anecdote or "in my experience" framing
- Mild swearing (where appropriate)

**Reject** comments that have any of:
- "Great question!" / "Excellent point!" / "This is so true!" openers
- Numbered listicle structure (1. 2. 3.)
- Em-dashes (one is borderline okay; two+ = reject)
- Generic "Hope this helps!" or "Good luck!" closers
- Words from the banned vocab list (delve, leverage, navigate, journey, landscape, etc.)

### Workflow

1. Open the subreddit "top of year" URL
2. Click into 3-4 threads that look like advice/discussion threads
3. Scroll comments, copy candidates into a scratch doc
4. Pick the best one per subreddit
5. Paste into the `text` field for `human_reddit_01` through `human_reddit_04`

**Anonymization**: change any specific usernames mentioned in the comment to "[name]". Keep the rest verbatim.

---

## 2. LinkedIn human samples (4) — 15-20 minutes

LinkedIn is harder because most posts aren't publicly indexed and feel templated. Best sources:

### Option A — Your own LinkedIn feed
Best source. Scroll your feed, find 4 posts/comments that feel undeniably human. Copy text. Anonymize names → "[name]".

### Option B — Jon's past posts
If Jon has posted on LinkedIn before, his posts are gold for calibration (his voice = what we want the tool to produce). Ask him for 1-2.

### Option C — Public LinkedIn URLs
Some posts are publicly viewable without login. Search Google for: `linkedin.com/posts copywriting founder lessons learned` (or similar). Hit-or-miss.

### Criteria

Look for posts that have:
- Specific numbers ($40k, 14 months, 8 clients, etc.)
- A personal failure or vulnerability
- Strong opinion (especially contrarian)
- Real story, not generic advice
- No "Excited to share" / "Here's what I learned from..." openers
- No emoji bullets (✅ ✨ 🔥) as content structure

**One should be a comment, not a post.** LinkedIn comments are usually more authentic than the posts themselves.

---

## 3. Team-private outreach (4) — 10 minutes

Ask in your team channel:

> "Hey team — building a calibration set for the OPS-51 humanizer. Need 4 real outreach messages (DMs or cold emails) that got replies. Send me your best one each — anonymized (no client names). 50-150 words each is ideal."

Target asks:
- 1 from Jon
- 1 from Julia
- 1 from Robert
- 1 from your own sent folder

Anonymize: replace any client/prospect names with "[name]" and company names with "[company]". Keep voice and structure intact.

---

## 4. Team-private Facebook (4) — 5-10 minutes

These you can pull yourself in 5 min from your own FB feed.

Look for:
1. **Casual congratulations comment** — friend's birthday, business win, etc.
2. **FB group comment with practical advice** — marketing/founder/copywriter groups have these
3. **Personal post or comment with humor / slang** — undeniably human, even short
4. **Specific praise comment** — congratulating someone but mentioning a real specific thing

If your own feed is light, ask Julia or Robert to grab from theirs.

---

## 5. Team-private email replies (4) — 10 minutes

Your or the team's sent folders. Sort by date, find recent ones.

Categories to grab:
1. Reply to a client question (mid-formal)
2. Reply declining/pushing back (direct but polite)
3. Internal team email (casual, often with shorthand)
4. Reply to a vendor/peer (natural mid-register)

Anonymize names and companies. Keep formatting (line breaks, signatures, casual punctuation) intact — these matter for detection.

---

## Anonymization rule

The whole point of the calibration set is to capture *natural voice* — so don't sanitize the writing itself. Only swap out identifying info:

- Real names → `[name]`
- Companies → `[company]`
- Specific URLs → `[url]`
- Specific dollar amounts → keep if generic ("$50k") / replace if revealing ("$2,847.50 from Client X")

Do NOT:
- Fix typos
- Smooth out casual phrasing
- Remove swearing or slang
- Convert fragments into complete sentences
- Replace contractions with full forms

---

## Final QA pass

Once all 50 samples are populated, do a sanity check before running calibration:

1. Read each AI sample — does it feel obviously AI? If any feel borderline, move them to borderline.
2. Read each human sample — does it feel obviously human? If any feel borderline, move them.
3. Read borderline samples — do they actually feel borderline? If any feel clearly AI or clearly human, re-label.

Then commit to the repo and point the calibration script at it.

---

## After calibration

Once the detector runs against this set and you've tuned severities, save the calibration results table to the repo too — that becomes the regression baseline. Any future severity change must be checked against this set to confirm samples still land in their `expected_range`.
