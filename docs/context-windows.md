# The Context windows card

The **Context windows** card on the [Dashboard](dashboard.md) answers three questions about a session: *how full is its context, how did it get there, and what is taking up the room?*

A model can only read a limited amount at once. That limit is the **context window**. When a conversation gets close to it, the tool **compacts** it: the older part is replaced by a short summary, so some detail is lost. This card helps you see that coming.

![The Context windows card: recent sessions on the left; the selected session's growth, compaction and breakdown on the right](images/dashboard-context-windows.png)

## Using it

The left side lists up to **six sessions**: running ones first, then the most recent. Click one, or use the **↑** and **↓** keys, to see it on the right. Until you pick one, the card shows the first in the list.

Each row shows the tokens in context, the window size and the percentage used. The bar turns **orange at 75%** and **red at 90%**.

On the right:

| Part | What it shows |
|---|---|
| **In context** and **free** | The size of the context at the model's latest reply, and the room left |
| **How it grew** | The context size reply by reply. A dashed line marks each compaction, with the size just before it. Hover to read any point |
| **What fills it** | The context split into system prompt, tools, memory files, skills, messages and so on |

## Where the numbers come from

| Number | Source |
|---|---|
| Tokens in context | Recorded by Claude Code with each reply. Work done by subagents is not included, because it has its own context |
| Compactions | Recorded by Claude Code when it happens |
| Window size | Taken from the session's latest **context report** for the model in use. Without one, FlowlyStack **guesses** from the model name (1M for Sonnet 5, Opus 5 and Fable, otherwise 200k; a session that ever went above 200k counts as 1M), and marks it **Estimated** |
| What fills it | The latest context report. Claude Code itself calls the category sizes **estimates** |

If a session was compacted after its latest reply, the card says so: the figures catch up with the next reply.

## Context reports

Claude Code saves a **context report** in a session's history when you type this in the session:

```
/context
```

We have confirmed this in the Claude desktop app's Code tab.

The **What fills it** bar comes from the newest report in the selected session, and the card shows when it was taken. It is a snapshot, so it can differ from the live figure above it. A report taken before the first reply is marked **taken at the start of the session**, and has few or no messages in it. Run `/context` again for a current picture.

A session without a report still shows its growth curve and says there is no report yet.

From a report, FlowlyStack keeps **only the totals per category**. The names of your memory files, skills, agents and tools are never read or stored.

## Other tools

- **Codex** records the context size and the window with each turn, so the list and the growth curve work. It has no "What fills it" section and no compaction markers.
- **Ollama** records no context size, so the card is not shown.

## If you used the earlier usage gauge

Version 0.2.0 replaced the **Usage limits** gauge with this card, for Claude Code and Codex. The gauge only compared your activity with your own busiest period. The setting `FLOWLYSTACK_SESSION_TOKENS` (and `limits.session_tokens` in `flowlystack.config.json`) is no longer used; you can delete it.

After you update, FlowlyStack reads your session history once more, by itself, to find the reports and compactions in it. Your existing totals don't change. History that the tool has already deleted can't be read again.
