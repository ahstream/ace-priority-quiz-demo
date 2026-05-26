require("dotenv").config(); // Load environment variables
//
const express = require("express");
const path = require("path");
const crypto = require("crypto");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const app = express();
const PORT = Number(process.env.PORT || 3001);
const MAX_QUEUE_POSITION = 12;
const GEMINI_API_KEY =
  process.env.GOOGLE_GEMINI_API_KEY || process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";
const GEMINI_MODEL_FALLBACKS = [
  GEMINI_MODEL,
  "gemini-2.0-flash",
  "gemini-1.5-flash-latest",
  "gemini-1.5-flash-001",
].filter((model, index, models) => model && models.indexOf(model) === index);
const geminiClient = GEMINI_API_KEY
  ? new GoogleGenerativeAI(GEMINI_API_KEY)
  : null;
const GEMINI_QUOTA_COOLDOWN_MS = Number(
  process.env.GEMINI_QUOTA_COOLDOWN_MS || 60 * 60 * 1000,
);
let geminiRetryAfter = 0;

console.info("Using Gemini client:", Boolean(geminiClient));

app.use(express.json());
app.use(express.static(path.resolve(__dirname, "..")));

const sessions = new Map();

function clamp(num, min, max) {
  return Math.min(max, Math.max(min, num));
}

function getOrCreateSession(input) {
  const sessionId =
    input && input.sessionId ? String(input.sessionId) : crypto.randomUUID();
  let state = sessions.get(sessionId);

  if (!state) {
    const queueSize = clamp(
      Number(input && input.queueSize) || MAX_QUEUE_POSITION,
      1,
      MAX_QUEUE_POSITION,
    );
    const initial = clamp(
      Number(input && input.initialQueuePosition) || 10,
      0,
      queueSize,
    );

    state = {
      sessionId,
      queueSize,
      queuePosition: initial,
      createdAt: Date.now(),
      questionCount: 0,
      answeredCount: 0,
    };
    sessions.set(sessionId, state);
  }

  return state;
}

function deriveAccessMode(state) {
  if (state.queuePosition <= 1) {
    return "priority";
  }
  if (state.queuePosition >= state.queueSize) {
    return "slow";
  }
  return "normal";
}

function buildFallbackAgentReply(message) {
  const text = String(message || "").trim();
  if (!text) {
    return "Could you share a bit more detail so I can help?";
  }

  const lower = text.toLowerCase();
  if (
    lower.includes("price") ||
    lower.includes("kostnad") ||
    lower.includes("pris")
  ) {
    return "I can help with pricing. Tell me which service or plan you are looking at, and I will break down the options.";
  }
  if (
    lower.includes("support") ||
    lower.includes("problem") ||
    lower.includes("help")
  ) {
    return "I am here to help. Share what is not working and what you have already tried, and we can troubleshoot quickly.";
  }

  return (
    'Agent response: Thanks for your message. I understand you said: "' +
    text +
    '". I can help you with the next step.'
  );
}

const AGENT_JOKES = [
  "Why did the router break up with the modem? It needed more space to connect.",
  "I told my Wi-Fi a joke, but it did not laugh. It is still buffering.",
  "Why was the phone so polite? It always had good call manners.",
  "I wanted to tell a telecom joke, but the signal dropped the punchline.",
];

function addJokeEverySecondQuestion(state, replyText) {
  if (!state || state.questionCount % 2 !== 0) {
    return replyText;
  }

  const joke = AGENT_JOKES[(state.questionCount / 2 - 1) % AGENT_JOKES.length];
  return replyText + "\n\nFunny bonus: " + joke;
}

function mapHistoryToGeminiMessages(history) {
  if (!Array.isArray(history)) {
    return [];
  }

  return history
    .slice(-8)
    .map((entry) => {
      const role = entry && entry.author === "user" ? "user" : "model";
      const content = String((entry && entry.text) || "").trim();
      if (!content) {
        return null;
      }
      return {
        role,
        parts: [{ text: content.slice(0, 1200) }],
      };
    })
    .filter(Boolean);
}

function isGeminiQuotaError(error) {
  const status = Number(error && error.status) || Number(error && error.code);
  const message = String((error && error.message) || "").toLowerCase();
  return (
    status === 429 ||
    message.includes("quota exceeded") ||
    message.includes("too many requests") ||
    message.includes("retry in")
  );
}

async function buildAgentReply(message, history) {
  const text = String(message || "").trim();

  if (!geminiClient) {
    return buildFallbackAgentReply(text);
  }

  if (Date.now() < geminiRetryAfter) {
    return buildFallbackAgentReply(text);
  }

  try {
    for (const modelName of GEMINI_MODEL_FALLBACKS) {
      try {
        const model = geminiClient.getGenerativeModel({
          model: modelName,
          systemInstruction:
            "You are ACE support agent for telecom customers. Be concise, helpful, and practical. If details are missing, ask one clear follow-up question.",
        });

        const result = await model.generateContent({
          contents: mapHistoryToGeminiMessages(history).concat([
            {
              role: "user",
              parts: [
                {
                  text:
                    text ||
                    "Please greet the customer and ask how you can help.",
                },
              ],
            },
          ]),
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 220,
          },
        });

        const content =
          result &&
          result.response &&
          typeof result.response.text === "function"
            ? result.response.text().trim()
            : "";

        if (content) {
          return content;
        }
      } catch (modelError) {
        if (String((modelError && modelError.message) || "").includes("404")) {
          continue;
        }
        if (isGeminiQuotaError(modelError)) {
          geminiRetryAfter = Date.now() + GEMINI_QUOTA_COOLDOWN_MS;
          console.warn(
            "Gemini quota exceeded; falling back until " +
              new Date(geminiRetryAfter).toISOString(),
          );
          return buildFallbackAgentReply(text);
        }
        throw modelError;
      }
    }
  } catch (error) {
    console.error(
      "Gemini request failed, using fallback reply:",
      error.message,
    );
  }

  return buildFallbackAgentReply(text);
}

app.post("/api/chat/session", (req, res) => {
  const state = getOrCreateSession(req.body || {});
  res.json({
    sessionId: state.sessionId,
    queueSize: state.queueSize,
    queuePosition: state.queuePosition,
    accessMode: deriveAccessMode(state),
  });
});

app.post("/api/chat/message", async (req, res) => {
  try {
    const body = req.body || {};
    const state = getOrCreateSession(body);
    const message = String(body.message || "");
    const history = Array.isArray(body.history) ? body.history : [];
    state.questionCount += 1;

    const requested = body.requestedQueuePosition;
    if (typeof requested === "number" && Number.isFinite(requested)) {
      state.queuePosition = clamp(Math.floor(requested), 0, state.queueSize);
    }

    let reply;
    let queued = false;

    if (state.queuePosition > 0) {
      const step = Math.floor(Math.random() * 3) + 1;
      state.queuePosition = Math.max(0, state.queuePosition - step);
      queued = state.queuePosition > 0;

      if (queued) {
        reply =
          "Queue update: you are now at position " +
          state.queuePosition +
          " of " +
          state.queueSize +
          ". An agent will reply soon.";
      } else {
        state.answeredCount += 1;
        reply =
          "You reached position 0. " +
          (await buildAgentReply(message, history));
        reply = addJokeEverySecondQuestion(state, reply);
      }
    } else {
      state.answeredCount += 1;
      reply = await buildAgentReply(message, history);
      reply = addJokeEverySecondQuestion(state, reply);
    }

    res.json({
      sessionId: state.sessionId,
      queueSize: state.queueSize,
      queuePosition: state.queuePosition,
      accessMode: deriveAccessMode(state),
      queued,
      reply,
    });
  } catch (error) {
    console.error("/api/chat/message failed:", error.message);
    res.status(500).json({
      error: "backend_error",
      message: "Unable to process chat message right now.",
    });
  }
});

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log("ACE backend listening on http://localhost:" + PORT);
});
