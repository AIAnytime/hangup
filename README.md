# Hangup

Listens to a suspicious phone call and tells you when to hang up. Speech recognition runs in the browser with Telegram's [TinyASR](https://huggingface.co/TelegramMessenger/TinyASR). Audio never leaves the device.

## Run

```bash
npm install
npm run models     # 71 MB of speech models, once
cp .env.example .env   # then fill in the keys
npm run build && npm start
```

Open http://127.0.0.1:3210 in Chrome. `npm run dev` works too. `npm test` checks the risk policy and number hiding.

## How it works

| Part | Runs on | Job |
|---|---|---|
| TinyASR, TinyLID, Silero VAD | Browser, WebAssembly, 4 threads | Speech to text, English or Spanish |
| Judge | Jev | 8 yes or no questions after every sentence |
| Policy | Plain code, `lib/policy.ts` | Turns the answers into a risk level |
| Coach | GPT 6 Luna, cleared by Jev | What to say and what to ask |
| Investigator | Claude Opus 5.6, web search, Reddit through Lurk | Checks the caller's claims |
| Radar | Grok 4.7, X search | Same scam in the last 30 days |
| Reporter | Claude Opus 5.6 | Complaint draft, for the FTC or FBI IC3, never sent for you |

Diagram: `architecture/solution-architecture.png`, editable in `architecture/solution-architecture.drawio`.

## Know before you use it

- It shows signals, not proof. A quiet screen does not mean a call is safe.
- The transcript text goes to Jev, OpenAI, Anthropic and xAI. Written numbers of 4 or more digits, and spoken runs of 4 or more, are hidden first. Names and addresses are not.
- The Investigator writes its own search terms from the transcript and sends them to web search and Lurk.
- Both speakers are mixed. TinyASR does not separate voices.
- Some US states need everyone on a call to agree to recording. Hangup stores nothing, but check your state's rule.
- The API routes have no login. Keep the app on 127.0.0.1 unless you add one.
- The three sample calls are fictional, set in the US, and use synthetic voices. The Social Security number in them comes from a block set aside for advertising and never issued. They are, built by `scripts/make-samples.mjs`.

## Credits

TinyASR by Telegram and dkaraush, Apache-2.0. The WebAssembly builds in `public/engine` come from its repository, and the worker threading code is adapted from its web demo.
