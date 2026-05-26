# ACE Chat Widget

A lightweight embeddable chat widget you can drop into any web page.

This version supports a URL-based quiz gate:

- Webpage config provides a source link.
- Widget fetches that page and generates 3 quiz questions.
- Questions are asked one at a time.
- Correct answer moves user up one queue position.
- Wrong answer sends user to last queue position.
- After each correct answer, widget asks if user wants another question.
- You can also inject a prepared 3-question quiz directly from webpage config.

## Quick start

```html
<script src="https://your-cdn/chat-widget.js"></script>
<script>
  ACEChatWidget.create({
    title: "Support",
    requireQuiz: true,
    quizSourceUrl: "https://www.telia.se",
    preparedQuiz: [
      {
        question: "What campaign title appears on telia.se?",
        options: ["Super-lordag 30 maj", "Winter Fiber Days", "Unlimited Friday", "App Week"],
        correctIndex: 0
      },
      {
        question: "What family extra-user price is shown?",
        options: ["179 kr/man", "99 kr/man", "249 kr/man", "399 kr/man"],
        correctIndex: 0
      },
      {
        question: "What is bundled with iPhone 16 in a highlighted offer?",
        options: ["AirPods 4", "iPad Mini", "Apple Watch SE", "TV4 Play"],
        correctIndex: 0
      }
    ],
    priorityDelayMs: 0,
    normalDelayMs: 600,
    slowDelayMs: 5000,
    fetchWebsiteText: async function (url) {
      const proxy = "https://api.allorigins.win/raw?url=" + encodeURIComponent(url);
      const res = await fetch(proxy);
      if (!res.ok) throw new Error("Unable to fetch URL");
      return await res.text();
    },
    launcherLabel: "Chat",
    transport: async function (message, history, meta) {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message, history: history, accessMode: meta.accessMode })
      });
      const data = await res.json();
      return data.reply;
    }
  });
</script>
```

For local demo, open `index.html` in a browser.

## Generate Prepared Quiz (Tiny Helper)

Run this helper to fetch `https://www.telia.se` and produce an injectable quiz file:

```bash
node scripts/generate-prepared-quiz.mjs
```

This writes `data/prepared-quiz.telia.js` with:

```js
window.TELIA_PREPARED_QUIZ = [ /* 3 quiz items */ ];
```

The demo page loads this generated file and injects it into `ACEChatWidget.create({ preparedQuiz: ... })`.

## Run Chat Backend

Install dependencies and start the local backend server:

```bash
npm install
npm start
```

Enable Gemini-powered agent answers by setting environment variables before start:

```bash
export GOOGLE_GEMINI_API_KEY="your_gemini_api_key"
export GEMINI_MODEL="gemini-1.5-flash"
npm start
```

If `GOOGLE_GEMINI_API_KEY` is not set, backend uses built-in fallback responses.

Server runs at `http://localhost:3001` and provides:

- `POST /api/chat/session` to initialize or resume queue session
- `POST /api/chat/message` to simulate queue progression and agent replies

Open `http://localhost:3001` in your browser to use the widget connected to backend.

## API

### `ACEChatWidget.create(options)`

Returns a widget instance.

Supported options:

- `title` (string)
- `subtitle` (string)
- `placeholder` (string)
- `sendButtonLabel` (string)
- `launcherLabel` (string)
- `welcomeMessage` (string)
- `position` (`"left"` or `"right"`)
- `offsetX` (number)
- `offsetY` (number)
- `zIndex` (number)
- `primaryColor` (string)
- `headerTextColor` (string)
- `panelWidth` (number)
- `panelHeight` (number)
- `autoOpen` (boolean)
- `showTimestamp` (boolean)
- `transport` (async function)
- `requireQuiz` (boolean, default `true`)
- `quizQuestionCount` (number, fixed to max `3`)
- `quizSourceUrl` (string, required when `requireQuiz` is `true`)
- `preparedQuiz` (array of exactly 3 quiz items to inject directly)
- `priorityDelayMs` (number)
- `normalDelayMs` (number)
- `slowDelayMs` (number)
- `queueSize` (number, default `20`)
- `initialQueuePosition` (number, default `10`)
- `fetchWebsiteText` (async function)

`transport(message, history, meta)` should return a string reply.

- `meta.accessMode` is one of `priority`, `normal`, `slow`.
- If `fetchWebsiteText` is not provided, the widget uses browser `fetch(url)` directly.
- Some websites block browser cross-origin requests; for production, fetch the page content server-side.
- If `preparedQuiz` is valid, the widget uses it immediately and skips URL fetching/generation.
- Queue-derived access mode: position `1` = `priority`, last position = `slow`, otherwise `normal`.

### Widget instance methods

- `open()`
- `close()`
- `toggle()`
- `destroy()`
- `sendMessage(text)`
- `addBotMessage(text)`
- `getHistory()`

## Files

- `widget/chat-widget.js` - embeddable widget script
- `index.html` - standalone demo page
- `scripts/generate-prepared-quiz.mjs` - tiny build-time helper for Telia quiz data
- `data/prepared-quiz.telia.js` - generated injected quiz asset
- `backend/server.js` - local Express backend for queue simulation and chat replies
