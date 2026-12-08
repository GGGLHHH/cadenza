### ⚠️ `@gedatou/cadenza-ai` moves to TanStack AI 1.x

The ai package now builds on `@tanstack/ai` 1.11 and the 1.x line of every adapter. 1.0 removed the APIs 0.x had deprecated, so an app on this release follows TanStack AI's "Upgrade to 1.0" guide for its own code. Through this package that comes to:

- **Move every `@tanstack/ai*` package to 1.x together.** A 1.x client needs a 1.x server.
- **Pass a `threadId` to every chat and generation hook.** `useChat`, `useSummarize`, `useTranscription` and `ChatClient` no longer make one up. Use a stable id per conversation: a new id on every render starts a new conversation.
- **Stop passing `addToolApprovalResponse` to `TranscriptProvider`.** The client function behind it is gone. Approvals are answered through `interrupts`; an `approval-requested` part with no live interrupt (history restored after a reload) renders no buttons.
- **The summarize and title routes need the run envelope.** `createSummarizeHandler` and `createTitleHandler` read their input from `forwardedProps` and answer 400 without `threadId` and `runId`, as `createTranscriptionHandler` does. The hooks send all of that already; only a hand-written client posting `{ data }` or the bare input has to change.
- **Scripted runs send a thinking signature as `REASONING_ENCRYPTED_VALUE`.** The `reasoning()` step no longer emits `STEP_STARTED` / `STEP_FINISHED`.
- **Two new part types.** `PartRenderers` gains `activity` and `subagent`. Neither has a built-in view; each renders only once its renderer is registered.
- **Model catalog.** Ten ids the adapters no longer list are gone: `gpt-5.6` (OpenAI), `claude-opus-5-fast` and `claude-opus-4-1` (Anthropic), `qwen/qwen3-max` (OpenRouter), `alibaba/qwen3-max` (Vercel AI Gateway), `pixtral-large-latest` (Mistral), and on Groq `llama-3.3-70b-versatile`, `llama-3.1-8b-instant`, `qwen/qwen3-32b` and `moonshotai/kimi-k2-instruct-0905`. Groq gains `qwen/qwen3.8-27b`. A selection stored in the browser that still names one of them no longer matches the catalog, and the chat route answers `unknown_model` until another model is picked.

The DeepSeek preset sends the same requests as on 0.x. It now lays out a conversation's history itself instead of leaning on TanStack's OpenAI base, whose 1.x layout DeepSeek has not been run against, and a test compares every request with the ones captured before the move.
