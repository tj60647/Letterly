# Next

Updated: 2026-11-30

## Where it stands

Letterly is a design tutorial and a working multi-agent letter writer, used to teach how to prototype agentic systems by bodystorming an activity first. The site at https://letterly.aroughidea.com/ answers and its heartbeat is green; the last feature work (#20, #21, September 2026) made the Eval Suite test saved instruction edits and redrew the System Diagram with similarity measures and stories, and #23 slowed the heartbeat to every two hours.

Its keys are on only during a workshop (TJ, 30 Nov 2026, from the access plan's step 2: anyone could make it spend, and its classes share one network address, so a list would have to name every student). Since 30 Nov `OPENROUTER_API_KEY` and `GOOGLE_API_KEY` are set for Preview only on Vercel (moved from Development the same day, so they stay off laptops: the access plan's step 13; previews need a Vercel sign-in), and production was published again without them: the site answers, `/api/health` answers 503, and nothing can spend. The heartbeat workflow is paused meanwhile, so it doesn't go red between workshops. The OpenRouter key `aroughidea-letterly-prod` itself is still on at OpenRouter, with $9.92 left of its $10 all-time cap.

Branch `claude/access-step-16` (access plan step 16, not merged yet): the server stops writing people's notes, messages and the generated letters into its logs; it logs sizes, counts, models, timings and error kinds instead.

## Next step

TJ reviews and merges the pull request from `claude/access-step-16`. Merging it publishes the site; nothing else needs doing.

## After that

- Make the Writers' Room honest about the Suggestion Matcher and the Line Art Generator: show what each one actually runs (the Line Art Generator's instruction is used as a prompt prefix), and make Reset delete the saved edit instead of saving a copy of the default.
- Save each agent's model choice, so the Eval Suite can send the model that was chosen.
- Stop the tone step generating twice, and resolve the Suggestions request that asks for a JSON object while its instruction says otherwise.
- Retry the Suggestion Matcher's embedding fallback when the request throws or returns something other than JSON, and update the System Diagram to match.
- Fix the sideways scroll on `/eval` at phone width (the Eval Suite's tab row).
- Letterly Role Cards, Design Quals, and the gaps in the facilitator kit.

## Blocked or waiting

- The pull request from `claude/access-step-16` waits on TJ's review.
- Before each workshop, the keys go back on; after it, off again. Ask Claude, or by hand:
  1. On: in the Vercel project `letterly`, Settings → Environment Variables, add Production to `OPENROUTER_API_KEY` and `GOOGLE_API_KEY` (they wait in Preview); publish production again (Deployments → the newest → Redeploy); check `/api/health` answers 200; turn the heartbeat workflow back on in the Actions tab.
  2. Off: take Production off both settings again (leave Preview), publish again, check `/api/health` answers 503, pause the heartbeat.
  The values wait in the Preview column, so nothing needs to be pasted; never put them back in Development, which puts them on laptops. With Claude: `vercel api` PATCH `/v9/projects/letterly/env/<id>` with `{"target": [...], "type": "encrypted"}`, then `vercel redeploy`.

## Open questions

- This plan was drafted by Claude on 2026-11-22 from the code and its history. Is the next step right?
