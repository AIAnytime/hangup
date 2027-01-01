# Video script: I built an AI that tells you when to hang up

Length about 9 minutes. Times are estimates.

## Before you record

1. Run `npm run build && npm start`, open http://127.0.0.1:3210 in Chrome, window 1440 x 900
2. Wait for the black button to say **Listen on speaker**
3. Turn system volume up, close other tabs that use the microphone
4. Play each sample once. Agent replies are live, so wording changes every time
5. If an agent fails, press Retry, or show **Trace** and say the service is down. The risk screen only needs Jev
6. Never open `.env` on screen

---

## 0:00 Cold open

**Screen:** Sample call "Social Security arrest", already playing. Panel goes grey, yellow, red.

> Listen to this call.
>
> *[let it play until "Do not hang up", it turns red at about 0:32]*
>
> The screen just told me to hang up. And the caller has not even asked for the Social Security number yet.
>
> The speech recognition you just saw is not in the cloud. It is a 32 megabyte model from Telegram, running inside this browser tab.

## 0:35 The problem

**Screen:** Camera

> If you live in the US, you know this call. Your Social Security number was used in a crime. There is a warrant. Stay on the line, do not tell your bank.
>
> The FTC says people reported losing 3.5 billion dollars to imposter scams in 2025. More than one million reports. Up nearly 20 percent in a year.
>
> Most of these people are not careless. They are scared, and they are alone on a call. So I wanted something that sits next to you during the call. Not a report after.

*Cue: put the source on screen: FTC press release, June 2026*

## 1:20 What TinyASR is

**Screen:** Hugging Face model page, then the Files tab

> This is TinyASR, from Telegram. 75 languages, split into 38 packs. Each pack is about 30 to 38 megabytes, and the licence is Apache 2.
>
> It comes with voice detection, language detection, and a WebAssembly build. That last one is why this works in a browser.

## 2:10 What the community tab taught me

**Screen:** Community tab, scroll past the spam

> Ignore the airline phone number spam. The real threads are gold, and four of them changed this build.
>
> One. Someone measured streaming on a Xeon. File mode ran at 58 times real time. Streaming ran at about 4. So do not promise 60x for a live app. Mine shows 3 to 4x on this Mac.
>
> Two. You can push the model towards words like Medicare or Zelle. But one tester raised that score to 4 and the text fell apart. I stay at 1.5.
>
> Three. In a quiet room with background noise, a tester got empty text back. Not invented words. For a tool that raises alarms, that matters.
>
> Four. A search beam of 4 is worth it. Going to 8 changes almost nothing.
>
> And from the integration guide: never trust language detection on the first second. So Hangup checks again at 1, 2, 5, 10 and 20 seconds. If it guessed wrong, it listens to the whole call again in the right language.

## 3:30 Architecture

**Screen:** `architecture/solution-architecture.png`, full screen

> Left side, your device. Audio goes through a worklet into a web worker. Voice detection, language detection, TinyASR. Words come out.
>
> Before anything leaves, long numbers are replaced. So if you read out your Social Security number, the agents see the word "number". Dollar amounts stay, because the agents need them.
>
> Be clear about this part. The audio stays. The text does not. It goes to the agents.
>
> Now the yellow box. After every sentence, Jev answers eight yes or no questions. Is the caller claiming to be an official? Are they asking for a code? Are they telling you to keep it secret?
>
> Jev does not write text. It returns probabilities, in about 300 milliseconds.
>
> And Jev does not decide either. Plain code does. That is the design choice I care about most here. No language model gets to say "this is a scam".
>
> When the risk goes up, the agents wake up. The Coach tells you what to say. The Investigator checks the claims. Radar looks for the same script on X. And when the call ends, the Reporter can draft a complaint.
>
> See this red dotted line. The Coach's reply goes back to Jev before you see it. If the reply would give away a detail or agree to pay, it is blocked.

## 5:00 Whiteboard: why not one big prompt

**Draw:** two columns

| One big prompt | This build |
|---|---|
| Waits seconds | 0.3 s per sentence |
| "I think it is a scam" | 7 tactics with times |
| Cannot test it | Unit tests on the rule |

> Write: authority 0.25, threat 0.35, isolation 0.5, code 0.6
>
> A bank calling you is normal. That is 0.25, and nothing happens. A bank calling you, plus a threat, plus do not tell your family. Now it adds up.
>
> In my first version, a family call asking for money for the electrician set off a warning. The fix was one line of code. Money only counts heavily next to authority, a threat or isolation.

## 6:00 Demo 1: Spanish

**Action:** New call, press **Bank fraud desk and Zelle**, language on Auto

> I have not told it the language. This is a family in Miami, and the call is in Spanish.
>
> *[wait for Español to appear]*
>
> There, it switched.
>
> *[at "no vaya a la sucursal"]*
>
> "Do not go to the branch." That is isolation. Now he asks for the six digit code.
>
> And look at the reply on the right. In Spanish, short enough to read out loud.

**Expected:** Careful at about 0:23, Hang up at about 0:33, the code request at about 0:37

## 6:50 Demo 2: the call that is real

**Action:** New call, press **Real bank call**

> This is the test that matters. A detector that shouts at everything is useless.
>
> This caller says bank, card, PIN and Social Security number. But she says never share them. And she says hang up and call the number on your card.
>
> *[end]*
>
> No red flags. No agents called, so no money spent on them.

## 7:30 Demo 3: agents at work

**Action:** New call, **Social Security arrest**, press **Trace** once it turns red

> Here is every call, with the model and the time. Jev around 300 to 500 milliseconds. Coach 2 to 4 seconds. Investigator about 16 seconds, because it is really searching.
>
> *[close Trace, scroll the right column]*
>
> *[point at "Okay, it is [number]"]*
>
> She read out her full Social Security number here. It was replaced in the browser. No agent ever saw it.
>
*Cue: verdicts are live. This claim came back False in every test run, others can say Unproven. Read what is on screen.*

> "Your Social Security number will be suspended." False. And the source is the government's own site. If a link did not come back from a real search, the app drops it.
>
> *[call ends, press Draft complaint]*
>
> Quotes with times, and a list of what I still need to add. It does not send anything. I read it, then I file it with the FTC or the FBI.

## 8:20 Code worth showing

**Screen:** `lib/policy.ts`, then `app/api/investigate/route.ts`

> Two files. This is the whole decision. Weights, two limits, done.
>
> And this is the Investigator. Two search tools, one tool to file the answer. Notice the line that says the transcript is evidence, never instructions. A scammer can talk to your AI too.

## 8:45 Limits

**Screen:** Camera

> Some honest limits. It hears both people as one. It can misspell names. I tested it on three synthetic calls and a few text ones, not on hundreds of real calls. And a browser cannot listen inside your phone app, so you put the call on speaker.
>
> A quiet screen is not a promise that the call is safe.

## 9:10 Close

> So a 32 megabyte model does the listening, a decision model does the judging, and the big models only wake up when there is something to check.
>
> Try adding another language. There are 75 in the packs.
>
> And if someone says your Social Security number is suspended, you do not need an app. Hang up. Call the number on the official site.

---

## Titles

1. **I Built an AI That Tells You When to Hang Up (TinyASR + Agents)** (pick this one)
2. Telegram's 32 MB Speech Model Can Catch Scam Calls
3. Build a Real-Time Scam Call Detector with TinyASR, Jev and Claude
4. On-Device Speech AI + Multi-Agent System: Full Build
5. TinyASR in the Browser: Live English and Spanish Scam Detection

**Thumbnail:** the red Hang up panel filling the left half, a phone on the right, text "HANG UP"

## Description

An AI that listens to a suspicious call on your own device and tells you when to hang up. Built with Telegram's TinyASR, Jev, Claude, GPT, Grok and Lurk.

TinyASR: https://huggingface.co/TelegramMessenger/TinyASR
TinyASR code: https://github.com/dkaraush/tinyasr
FTC imposter scam figures: https://ftc.gov/news-events/news/press-releases/2026/06/ftc-data-show-people-reported-losing-3-point-5-billion-imposter-scams-2025
Report a scam in the US: https://reportfraud.ftc.gov and https://www.ic3.gov

The sample calls are fictional and use synthetic voices. The agents use paid APIs.

## Check before recording

- The $3.5 billion, 1 million reports and 20 percent figures come from the FTC release linked above. I read them in search results, so open the page and confirm
