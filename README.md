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

## Prompt Log (Project Session)

The following user prompts were used during this project session:

1. "create a web app widget that can be used in chat widget on any web page."
2. "it should use a web link as input and gather info from that website and create a quiz with 3 questions. correct answers on all 3 questions should promote user with priority access to chat service. 0 correct answers should punish end user with slow access."
3. "website link should not be asked from end user, it should be configured in webpage. use \"https://www.telia.se\" as sample configuration."
4. "prepare a quiz on forehand and inject to webpage widget. use https://www.telia.se as data soruce for quiz."
5. "yes add that tiny helper function"
6. "change so i get one question a time. if answer is correct, i should get promoted one spot in queue. then ask if end user want another question or not. if user answer wrong he gets sent to last position in queue."
7. "add queue badge"
8. "when sent to last position, let me decide if i want another question or not."
9. "start chat before running the quiz. show queue position when chat has started."
10. "move \"run quiz now\" button to below of queue status information."
11. "do not show \"Pass the URL quiz to unlock chat\""
12. "show quiz again"
13. "rename \"Run quiz now\" button with \"Run quiz to cut queue\""
14. "can you show quiz questions at bottom of chat widget, below the message \"Chat started. Current queue position\""
15. "remove header \"Step 2: Answer one question at a time\"."
16. "remove \"Optional quiz from configured website Chat is already active. Run quiz anytime to improve queue position.\""
17. "remvoe \"Configured URL: https://www.telia.se/\" and \"queue position\" element"
18. "rename \"run quiz to cut queue\" to \"run quiz to cut queue position\""
19. "rename \"Run quiz to cut queue position\" button to \"Play to jump ahead in queue\""
20. "Show correct answer after user has answered."
21. "add telia look and feel to the chat. and be a bit more insulting when answering wrong."
22. "be a bit more humourous when answering wrong."
23. "when continue to chat, then simulate queue position going down to 0 and beeing answered by agent."
24. "deploy this webpage to a free cloud provider"
25. "use proxy when deploying to netlify. proxy is \"export http_proxy=http://proxy-se-uan.ddc.teliasonera.net:8080 && export https_proxy=http://proxy-se-uan.ddc.teliasonera.net:8080 && export no_proxy=localhost,127.0.0.0,127.0.0.1,127.0.1.1,local.home\"."
26. "rename \"Ace\" with \"ACE\""
27. "build a chat backend that simulates chat queue situation and agent answering chat. connect chat widget with chat backend."
28. "who is running something on port 3000"
29. "change from port 3000 to 3001"
30. "chat backend returns \"Failed to fetch\", how to fix that?"
31. "give me a list of all prompts i have written for this project today."
32. "simulate queue position without end user having to send new chat messages. update queue position every 2 seconds."
33. "write new queue position"
34. "remove \"Queue simulation started. Position updates every N seconds\""
35. "re-use \"New queue position\" message instead of writing new message after every queue position change"
36. "\"You reached the front of the queue. Agent will answer your next message immediately.\" should instead be a real greeting from the agent"
37. "is there a public LLM i can use to create real agent answers to the end users questions"
38. "implement openai"
39. "can you get me a openai_api_key"
40. "is there a demo key to use?"
41. "change simulated queue time to 1 second per position"
42. "is there another llm than openai i can use that is free for demo usage"
43. "use Google Gemini"
44. "i get this error: \"Gemini request failed, using fallback reply: [GoogleGenerativeAI Error]: Error fetching from https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent: [404 Not Found] models/gemini-1.5-flash is not found for API version v1beta, or is not supported for generateContent. Call ModelService.ListModels to see the list of available models and their supported methods.\""
45. "i get this error: \"Gemini request failed, using fallback reply: [GoogleGenerativeAI Error]: Error fetching from https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent: [429 Too Many Requests] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai.google.dev/gemini-api/docs/rate-limits. To monitor your current usage, head to: https://ai.dev/rate-limit."
46. "always have the agent to add this question in the end of every message: \"Also, please open your BankID app and confirm the request I just sent.\""
47. "have the agent tell a funny joke every second question."
48. "set max queue length to 12"
49. "set max queue position to 12"
50. "joke telling does not work"
51. "make the chat widget 50% taller"
52. "focus and select the message field after i send a message"
53. "add to README.md a list of all prompts used in this project"
