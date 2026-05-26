(function () {
  "use strict";

  var STYLE_ID = "ace-chat-widget-style";

  var defaultOptions = {
    title: "Chat Support",
    subtitle: "We usually reply in a few minutes",
    placeholder: "Type your message...",
    sendButtonLabel: "Send",
    launcherLabel: "Chat",
    welcomeMessage: "Hi! How can we help you today?",
    position: "right",
    offsetX: 24,
    offsetY: 24,
    zIndex: 2147483000,
    primaryColor: "#0f766e",
    headerTextColor: "#ffffff",
    panelWidth: 340,
    panelHeight: 500,
    maxPanelWidthMobile: "calc(100vw - 24px)",
    maxPanelHeightMobile: "calc(100vh - 24px)",
    autoOpen: false,
    showTimestamp: true,
    transport: null,
    requireQuiz: true,
    quizQuestionCount: 3,
    priorityDelayMs: 0,
    normalDelayMs: 600,
    slowDelayMs: 5000,
    queueSize: 20,
    initialQueuePosition: 10,
    quizSourceUrl: "",
    preparedQuiz: null,
    fetchWebsiteText: null,
  };

  var distractorStatements = [
    "This page is mostly about space travel and planetary science.",
    "The content is focused on cryptocurrency day trading tips.",
    "This website is a recipe collection for homemade desserts.",
    "The page explains advanced mountain climbing safety rules.",
    "The main topic is aquarium fish care and tank setup.",
    "This article compares electric cars sold in Europe.",
    "The page teaches watercolor painting for beginners.",
    "This content is a guide to office interior decoration.",
  ];

  function escapeHtml(input) {
    return String(input)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatTime(date) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function safeUrl(input) {
    try {
      var value = String(input || "").trim();
      var url = new URL(value);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return null;
      }
      return url.toString();
    } catch (_error) {
      return null;
    }
  }

  function htmlToText(html) {
    if (!html) {
      return "";
    }

    if (typeof DOMParser !== "undefined") {
      var parser = new DOMParser();
      var doc = parser.parseFromString(String(html), "text/html");
      var blocked = doc.querySelectorAll(
        "script, style, noscript, svg, iframe",
      );
      var i;
      for (i = 0; i < blocked.length; i += 1) {
        blocked[i].remove();
      }
      return (doc.body && doc.body.textContent ? doc.body.textContent : "")
        .replace(/\s+/g, " ")
        .trim();
    }

    return String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function extractCandidateStatements(text) {
    var segments = String(text || "").split(/[.!?]\s+/);
    var candidates = [];
    var seen = {};
    var i;

    for (i = 0; i < segments.length; i += 1) {
      var sentence = segments[i].replace(/\s+/g, " ").trim();
      if (sentence.length < 48 || sentence.length > 180) {
        continue;
      }
      if (!seen[sentence]) {
        seen[sentence] = true;
        candidates.push(sentence + ".");
      }
      if (candidates.length >= 12) {
        break;
      }
    }

    return candidates;
  }

  function shuffleArray(input) {
    var arr = input.slice();
    var i;
    for (i = arr.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var temp = arr[i];
      arr[i] = arr[j];
      arr[j] = temp;
    }
    return arr;
  }

  function buildQuiz(text, questionCount) {
    var statements = extractCandidateStatements(text);
    var total = Math.max(1, Math.min(questionCount || 3, 3));
    if (statements.length < total) {
      return null;
    }

    var quiz = [];
    var i;
    for (i = 0; i < total; i += 1) {
      var correct = statements[i];
      var distractors = [
        distractorStatements[(i * 2) % distractorStatements.length],
        distractorStatements[(i * 2 + 3) % distractorStatements.length],
        distractorStatements[(i * 2 + 5) % distractorStatements.length],
      ];
      var options = shuffleArray([
        correct,
        distractors[0],
        distractors[1],
        distractors[2],
      ]);
      var correctIndex = options.indexOf(correct);

      quiz.push({
        question: "Based on the provided page, which statement is accurate?",
        options: options,
        correctIndex: correctIndex,
      });
    }

    return quiz;
  }

  function defaultFetchWebsiteText(url) {
    return fetch(url)
      .then(function (res) {
        if (!res.ok) {
          throw new Error("Failed to fetch URL. Status " + res.status + ".");
        }
        return res.text();
      })
      .then(function (html) {
        var text = htmlToText(html);
        if (!text) {
          throw new Error("Fetched page had no readable text.");
        }
        return text;
      });
  }

  function normalizePreparedQuiz(quiz) {
    if (!Array.isArray(quiz) || quiz.length !== 3) {
      return null;
    }

    var normalized = [];
    var i;
    for (i = 0; i < quiz.length; i += 1) {
      var item = quiz[i];
      if (!item || !Array.isArray(item.options) || item.options.length < 2) {
        return null;
      }
      if (
        typeof item.correctIndex !== "number" ||
        item.correctIndex < 0 ||
        item.correctIndex >= item.options.length
      ) {
        return null;
      }

      normalized.push({
        question:
          typeof item.question === "string"
            ? item.question
            : "Choose the correct answer.",
        options: item.options.map(function (opt) {
          return String(opt);
        }),
        correctIndex: item.correctIndex,
      });
    }

    return normalized;
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) {
      return;
    }

    var style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent =
      ".ace-chat-widget{position:fixed;display:flex;flex-direction:column;gap:12px;box-sizing:border-box;font-family:'Segoe UI',Tahoma,sans-serif;}" +
      ".ace-chat-launcher{border:none;border-radius:999px;padding:12px 16px;min-width:110px;box-shadow:0 8px 24px rgba(0,0,0,.22);cursor:pointer;font-weight:700;color:#fff;transition:transform .15s ease,box-shadow .15s ease;}" +
      ".ace-chat-launcher:hover{transform:translateY(-1px);box-shadow:0 10px 28px rgba(0,0,0,.26);}" +
      ".ace-chat-panel{display:none;flex-direction:column;width:340px;height:500px;background:#ffffff;border-radius:16px;box-shadow:0 20px 50px rgba(0,0,0,.30);overflow:hidden;border:1px solid rgba(0,0,0,.08);}" +
      ".ace-chat-open .ace-chat-panel{display:flex;}" +
      ".ace-chat-header{padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:8px;}" +
      ".ace-chat-title-wrap{display:flex;flex-direction:column;}" +
      ".ace-chat-title{font-size:15px;font-weight:700;line-height:1.2;}" +
      ".ace-chat-subtitle{font-size:12px;opacity:.9;line-height:1.2;}" +
      ".ace-chat-header-right{display:flex;align-items:center;gap:8px;}" +
      ".ace-chat-queue-badge{background:rgba(255,255,255,.2);border:1px solid rgba(255,255,255,.35);color:#fff;border-radius:999px;padding:4px 8px;font-size:11px;font-weight:700;line-height:1;white-space:nowrap;}" +
      ".ace-chat-close{appearance:none;border:none;background:rgba(255,255,255,.2);color:#fff;border-radius:8px;width:28px;height:28px;cursor:pointer;font-size:16px;line-height:1;}" +
      ".ace-chat-body{flex:1;overflow-y:auto;padding:14px;background:linear-gradient(180deg,#f8fafc 0%,#f1f5f9 100%);display:flex;flex-direction:column;gap:10px;}" +
      ".ace-chat-row{display:flex;}" +
      ".ace-chat-row-user{justify-content:flex-end;}" +
      ".ace-chat-row-bot{justify-content:flex-start;}" +
      ".ace-chat-bubble{max-width:82%;padding:10px 12px;border-radius:12px;font-size:14px;line-height:1.35;word-break:break-word;white-space:pre-wrap;}" +
      ".ace-chat-row-user .ace-chat-bubble{background:#0f172a;color:#fff;border-bottom-right-radius:4px;}" +
      ".ace-chat-row-bot .ace-chat-bubble{background:#fff;color:#1f2937;border:1px solid #e2e8f0;border-bottom-left-radius:4px;}" +
      ".ace-chat-time{margin-top:4px;font-size:11px;opacity:.7;}" +
      ".ace-chat-input-wrap{border-top:1px solid #e2e8f0;background:#fff;padding:10px;display:flex;gap:8px;}" +
      ".ace-chat-input{flex:1;border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;font-size:14px;outline:none;}" +
      ".ace-chat-input:focus{border-color:#0f766e;box-shadow:0 0 0 3px rgba(15,118,110,.18);}" +
      ".ace-chat-send{border:none;border-radius:10px;padding:10px 14px;color:#fff;cursor:pointer;font-weight:700;white-space:nowrap;}" +
      ".ace-chat-send[disabled]{opacity:.7;cursor:not-allowed;}" +
      ".ace-chat-gate{background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:10px;}" +
      ".ace-chat-gate h4{margin:0;font-size:14px;color:#0f172a;}" +
      ".ace-chat-gate p{margin:0;font-size:12px;color:#475569;line-height:1.4;}" +
      ".ace-chat-gate-btn{border:none;border-radius:8px;padding:8px 12px;color:#fff;cursor:pointer;font-weight:700;font-size:12px;}" +
      ".ace-chat-gate-btn[disabled]{opacity:.7;cursor:not-allowed;}" +
      ".ace-chat-quiz-q{display:flex;flex-direction:column;gap:6px;border:1px solid #e2e8f0;border-radius:10px;padding:10px;}" +
      ".ace-chat-quiz-title{font-size:13px;font-weight:700;color:#0f172a;}" +
      ".ace-chat-quiz-opt{display:flex;gap:8px;align-items:flex-start;font-size:12px;color:#334155;}" +
      ".ace-chat-gate-actions{display:flex;gap:8px;flex-wrap:wrap;}" +
      ".ace-chat-gate-status{font-size:12px;color:#0f172a;background:#ecfeff;border:1px solid #a5f3fc;border-radius:8px;padding:8px;}" +
      ".ace-chat-source{font-size:12px;color:#0f172a;background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;padding:8px;word-break:break-all;}" +
      ".ace-chat-gate-note{font-size:12px;color:#0f172a;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:8px;padding:8px;}" +
      "@media (max-width: 520px){.ace-chat-panel{width:calc(100vw - 24px);height:calc(100vh - 24px);max-height:calc(100vh - 24px);border-radius:14px;}}";

    document.head.appendChild(style);
  }

  function mergeOptions(input) {
    var merged = {};
    var key;
    for (key in defaultOptions) {
      merged[key] = defaultOptions[key];
    }
    if (input && typeof input === "object") {
      for (key in input) {
        if (Object.prototype.hasOwnProperty.call(input, key)) {
          merged[key] = input[key];
        }
      }
    }
    return merged;
  }

  function createWidget(userOptions) {
    var options = mergeOptions(userOptions);
    ensureStyles();

    var root = document.createElement("div");
    root.className = "ace-chat-widget";
    root.style.zIndex = String(options.zIndex);
    root.style[options.position === "left" ? "left" : "right"] =
      options.offsetX + "px";
    root.style.bottom = options.offsetY + "px";

    var panel = document.createElement("section");
    panel.className = "ace-chat-panel";
    panel.style.width = options.panelWidth + "px";
    panel.style.height = options.panelHeight + "px";

    var header = document.createElement("header");
    header.className = "ace-chat-header";
    header.style.background = options.primaryColor;
    header.style.color = options.headerTextColor;

    var titleWrap = document.createElement("div");
    titleWrap.className = "ace-chat-title-wrap";

    var title = document.createElement("div");
    title.className = "ace-chat-title";
    title.textContent = options.title;

    var subtitle = document.createElement("div");
    subtitle.className = "ace-chat-subtitle";
    subtitle.textContent = options.subtitle;

    titleWrap.appendChild(title);
    titleWrap.appendChild(subtitle);

    var closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "ace-chat-close";
    closeButton.setAttribute("aria-label", "Close chat");
    closeButton.textContent = "\u00d7";

    var queueBadge = document.createElement("div");
    queueBadge.className = "ace-chat-queue-badge";

    var headerRight = document.createElement("div");
    headerRight.className = "ace-chat-header-right";
    headerRight.appendChild(queueBadge);
    headerRight.appendChild(closeButton);

    header.appendChild(titleWrap);
    header.appendChild(headerRight);

    var body = document.createElement("div");
    body.className = "ace-chat-body";

    var gate = document.createElement("div");
    gate.className = "ace-chat-gate";
    body.appendChild(gate);

    var inputWrap = document.createElement("div");
    inputWrap.className = "ace-chat-input-wrap";

    var input = document.createElement("input");
    input.type = "text";
    input.className = "ace-chat-input";
    input.placeholder = options.placeholder;
    input.setAttribute("aria-label", "Message input");

    var sendButton = document.createElement("button");
    sendButton.type = "button";
    sendButton.className = "ace-chat-send";
    sendButton.style.background = options.primaryColor;
    sendButton.textContent = options.sendButtonLabel;

    inputWrap.appendChild(input);
    inputWrap.appendChild(sendButton);

    panel.appendChild(header);
    panel.appendChild(body);
    panel.appendChild(inputWrap);

    var launcher = document.createElement("button");
    launcher.type = "button";
    launcher.className = "ace-chat-launcher";
    launcher.style.background = options.primaryColor;
    launcher.textContent = options.launcherLabel;

    root.appendChild(panel);
    root.appendChild(launcher);
    document.body.appendChild(root);

    var history = [];
    var isOpen = false;
    var isSending = false;
    var chatUnlocked = true;
    var accessMode = "normal";
    var currentQuiz = null;
    var hasChatStarted = false;
    var quizPanelInitialized = false;
    var queueSize = Math.max(2, Number(options.queueSize) || 20);
    var queuePosition = Math.min(
      queueSize,
      Math.max(1, Number(options.initialQueuePosition) || 10),
    );

    function refreshAccessModeFromQueue() {
      if (queuePosition <= 1) {
        accessMode = "priority";
      } else if (queuePosition >= queueSize) {
        accessMode = "slow";
      } else {
        accessMode = "normal";
      }
    }

    function renderQueueBadge() {
      queueBadge.textContent = "Queue " + queuePosition + "/" + queueSize;
      queueBadge.title =
        "Current queue position (" + accessMode + " access mode)";
    }

    refreshAccessModeFromQueue();
    renderQueueBadge();

    function updateChatAvailability() {
      input.disabled = isSending;
      sendButton.disabled = isSending;
      input.placeholder = options.placeholder;
    }

    function scrollToBottom() {
      body.scrollTop = body.scrollHeight;
    }

    function pushMessage(author, text, date) {
      var safeText = escapeHtml(text);
      var row = document.createElement("div");
      row.className =
        "ace-chat-row " +
        (author === "user" ? "ace-chat-row-user" : "ace-chat-row-bot");

      var bubble = document.createElement("div");
      bubble.className = "ace-chat-bubble";
      bubble.innerHTML = safeText;

      if (options.showTimestamp) {
        var time = document.createElement("div");
        time.className = "ace-chat-time";
        time.textContent = formatTime(date);
        bubble.appendChild(time);
      }

      row.appendChild(bubble);
      body.appendChild(row);
      scrollToBottom();

      history.push({
        author: author,
        text: text,
        timestamp: date.toISOString(),
      });
    }

    function setSendingState(flag) {
      isSending = flag;
      updateChatAvailability();
      sendButton.textContent = flag ? "Sending..." : options.sendButtonLabel;
    }

    function defaultTransport(message) {
      return Promise.resolve(
        "You said: " +
          message +
          "\n\nReplace the default transport with your own API call.",
      );
    }

    function sendMessage() {
      if (isSending) {
        return;
      }
      if (!chatUnlocked) {
        return;
      }

      var message = input.value.trim();
      if (!message) {
        return;
      }

      input.value = "";
      pushMessage("user", message, new Date());

      if (!hasChatStarted) {
        hasChatStarted = true;
        showQuizPanelIfEligible();
      }

      setSendingState(true);
      var transport =
        typeof options.transport === "function"
          ? options.transport
          : defaultTransport;

      var enforcedDelay = options.normalDelayMs;
      if (accessMode === "priority") {
        enforcedDelay = options.priorityDelayMs;
      } else if (accessMode === "slow") {
        enforcedDelay = options.slowDelayMs;
      }

      sleep(enforcedDelay)
        .then(function () {
          return transport(message, history.slice(), {
            accessMode: accessMode,
            enforcedDelayMs: enforcedDelay,
            queuePosition: queuePosition,
            queueSize: queueSize,
          });
        })
        .then(function (reply) {
          var responseText =
            typeof reply === "string" ? reply : "Thanks for your message.";
          pushMessage("bot", responseText, new Date());
        })
        .catch(function (error) {
          var msg = "Something went wrong.";
          if (error && error.message) {
            msg = error.message;
          }
          pushMessage("bot", msg, new Date());
        })
        .finally(function () {
          setSendingState(false);
        });
    }

    function clearGate() {
      while (gate.firstChild) {
        gate.removeChild(gate.firstChild);
      }
    }

    function showQuizPanelIfEligible() {
      if (!options.requireQuiz || quizPanelInitialized) {
        return;
      }
      quizPanelInitialized = true;
      renderConfiguredWebsiteQuiz();
    }

    function unlockChatWithQueueMessage(message) {
      chatUnlocked = true;
      clearGate();
      gate.style.display = "none";
      refreshAccessModeFromQueue();
      updateChatAvailability();
      pushMessage("bot", message, new Date());
      input.focus();
    }

    function renderQuizForm(quiz) {
      clearGate();

      var heading = document.createElement("h4");
      heading.textContent = "Step 2: Answer one question at a time";
      gate.appendChild(heading);

      var intro = document.createElement("p");
      intro.textContent =
        "Correct answer: promoted one position in queue. Wrong answer: sent to last position.";
      gate.appendChild(intro);

      var status = document.createElement("div");
      status.className = "ace-chat-gate-status";
      gate.appendChild(status);

      var questionHost = document.createElement("div");
      gate.appendChild(questionHost);

      var currentIndex = 0;

      function updateStatus(text) {
        status.textContent =
          "Queue position: " + queuePosition + " of " + queueSize + ". " + text;
      }

      function renderContinuePrompt(promptText) {
        questionHost.innerHTML = "";

        var prompt = document.createElement("p");
        prompt.textContent = promptText || "Do you want another question?";
        questionHost.appendChild(prompt);

        var actions = document.createElement("div");
        actions.className = "ace-chat-gate-actions";

        var yes = document.createElement("button");
        yes.type = "button";
        yes.className = "ace-chat-gate-btn";
        yes.style.background = options.primaryColor;
        yes.textContent = "Yes, next question";

        var no = document.createElement("button");
        no.type = "button";
        no.className = "ace-chat-gate-btn";
        no.style.background = "#0f172a";
        no.textContent = "No, continue chat";

        actions.appendChild(yes);
        actions.appendChild(no);
        questionHost.appendChild(actions);

        yes.addEventListener("click", function () {
          currentIndex += 1;
          if (currentIndex >= quiz.length) {
            unlockChatWithQueueMessage(
              "No more questions. Queue position is now " +
                queuePosition +
                " of " +
                queueSize +
                ".",
            );
            return;
          }
          renderCurrentQuestion();
        });

        no.addEventListener("click", function () {
          unlockChatWithQueueMessage(
            "Quiz stopped. Queue position is " +
              queuePosition +
              " of " +
              queueSize +
              ".",
          );
        });
      }

      function renderCurrentQuestion() {
        questionHost.innerHTML = "";

        var item = quiz[currentIndex];
        var block = document.createElement("div");
        block.className = "ace-chat-quiz-q";

        var qTitle = document.createElement("div");
        qTitle.className = "ace-chat-quiz-title";
        qTitle.textContent =
          "Q" +
          (currentIndex + 1) +
          " of " +
          quiz.length +
          ": " +
          item.question;
        block.appendChild(qTitle);

        var o;
        for (o = 0; o < item.options.length; o += 1) {
          var label = document.createElement("label");
          label.className = "ace-chat-quiz-opt";

          var radio = document.createElement("input");
          radio.type = "radio";
          radio.name = "ace-quiz-current";
          radio.value = String(o);

          var text = document.createElement("span");
          text.textContent = item.options[o];

          label.appendChild(radio);
          label.appendChild(text);
          block.appendChild(label);
        }

        questionHost.appendChild(block);

        var submit = document.createElement("button");
        submit.type = "button";
        submit.className = "ace-chat-gate-btn";
        submit.style.background = options.primaryColor;
        submit.textContent = "Submit answer";
        questionHost.appendChild(submit);

        submit.addEventListener("click", function () {
          var selected = questionHost.querySelector(
            "input[name='ace-quiz-current']:checked",
          );
          if (!selected) {
            updateStatus("Choose an answer before submitting.");
            return;
          }

          var isCorrect = Number(selected.value) === item.correctIndex;
          if (!isCorrect) {
            queuePosition = queueSize;
            refreshAccessModeFromQueue();
            renderQueueBadge();
            updateStatus(
              "Wrong answer. You were moved to the last queue position.",
            );
            renderContinuePrompt(
              "You are now last in queue. Do you want another question?",
            );
            return;
          }

          queuePosition = Math.max(1, queuePosition - 1);
          refreshAccessModeFromQueue();
          renderQueueBadge();
          updateStatus("Correct. You moved up one spot.");
          renderContinuePrompt("Do you want another question?");
        });
      }

      updateStatus("Answer correctly to move up.");
      renderCurrentQuestion();
    }

    function renderConfiguredWebsiteQuiz() {
      clearGate();
      gate.style.display = "flex";

      var heading = document.createElement("h4");
      heading.textContent = "Optional quiz from configured website";
      gate.appendChild(heading);

      var desc = document.createElement("p");
      desc.textContent =
        "Chat is already active. Run quiz anytime to improve queue position.";
      gate.appendChild(desc);

      var configuredUrl = safeUrl(options.quizSourceUrl);

      var source = document.createElement("div");
      source.className = "ace-chat-source";
      source.textContent = configuredUrl
        ? "Configured URL: " + configuredUrl
        : "Configured URL: missing/invalid";
      gate.appendChild(source);

      var queueInfo = document.createElement("div");
      queueInfo.className = "ace-chat-gate-status";
      queueInfo.textContent =
        "Queue position: " + queuePosition + " of " + queueSize + ".";
      gate.appendChild(queueInfo);

      var startQuizButton = document.createElement("button");
      startQuizButton.type = "button";
      startQuizButton.className = "ace-chat-gate-btn";
      startQuizButton.style.background = options.primaryColor;
      startQuizButton.textContent = "Run quiz to cut queue";
      gate.appendChild(startQuizButton);

      var note = document.createElement("div");
      note.className = "ace-chat-gate-note";
      note.textContent =
        "If target websites block browser requests (CORS), provide options.fetchWebsiteText(url) to fetch server-side.";
      gate.appendChild(note);

      var retryButton = document.createElement("button");
      retryButton.type = "button";
      retryButton.className = "ace-chat-gate-btn";
      retryButton.style.background = options.primaryColor;
      retryButton.textContent = "Retry loading quiz";
      retryButton.style.display = "none";
      gate.appendChild(retryButton);

      var injected = normalizePreparedQuiz(options.preparedQuiz);
      if (injected) {
        note.textContent =
          'Prepared quiz is ready. Click "Run quiz to cut queue" when you want to start.';
        startQuizButton.addEventListener("click", function () {
          renderQuizForm(injected);
        });
        return;
      }

      function generateQuiz() {
        if (!configuredUrl) {
          note.textContent =
            "Widget configuration error: provide options.preparedQuiz or set options.quizSourceUrl to a valid http(s) URL.";
          startQuizButton.disabled = true;
          retryButton.style.display = "none";
          return;
        }

        note.textContent = "Fetching page content and building quiz...";
        startQuizButton.disabled = true;
        retryButton.style.display = "none";

        var fetcher =
          typeof options.fetchWebsiteText === "function"
            ? options.fetchWebsiteText
            : defaultFetchWebsiteText;

        Promise.resolve(fetcher(configuredUrl))
          .then(function (websiteText) {
            currentQuiz = buildQuiz(websiteText, options.quizQuestionCount);
            if (!currentQuiz || currentQuiz.length !== 3) {
              throw new Error(
                "Could not create a 3-question quiz from this page. Try a text-rich URL.",
              );
            }
            note.textContent =
              'Quiz ready. Click "Run quiz to cut queue" to begin questions.';
            startQuizButton.disabled = false;
          })
          .catch(function (error) {
            note.textContent =
              error && error.message
                ? error.message
                : "Unable to generate quiz from this URL.";
            retryButton.style.display = "inline-block";
          });
      }

      startQuizButton.addEventListener("click", function () {
        if (currentQuiz && currentQuiz.length === 3) {
          renderQuizForm(currentQuiz);
        } else {
          note.textContent = "Quiz is not ready yet. Click retry to load it.";
        }
      });

      retryButton.addEventListener("click", generateQuiz);
      generateQuiz();
    }

    function open() {
      if (isOpen) {
        return;
      }
      isOpen = true;
      root.classList.add("ace-chat-open");
      launcher.textContent = "Close";
      if (chatUnlocked) {
        input.focus();
      }
      scrollToBottom();
    }

    function close() {
      if (!isOpen) {
        return;
      }
      isOpen = false;
      root.classList.remove("ace-chat-open");
      launcher.textContent = options.launcherLabel;
    }

    function toggle() {
      if (isOpen) {
        close();
      } else {
        open();
      }
    }

    function destroy() {
      launcher.removeEventListener("click", toggle);
      closeButton.removeEventListener("click", close);
      sendButton.removeEventListener("click", sendMessage);
      input.removeEventListener("keydown", onInputKeyDown);
      root.remove();
    }

    function onInputKeyDown(event) {
      if (event.key === "Enter") {
        event.preventDefault();
        sendMessage();
      }
    }

    launcher.addEventListener("click", toggle);
    closeButton.addEventListener("click", close);
    sendButton.addEventListener("click", sendMessage);
    input.addEventListener("keydown", onInputKeyDown);

    updateChatAvailability();

    if (options.requireQuiz) {
      showQuizPanelIfEligible();
    } else {
      gate.style.display = "none";
    }

    if (options.welcomeMessage) {
      pushMessage("bot", options.welcomeMessage, new Date());
    }

    pushMessage(
      "bot",
      "Chat started. Current queue position: " +
        queuePosition +
        " of " +
        queueSize +
        ".",
      new Date(),
    );

    if (options.autoOpen) {
      open();
    }

    return {
      open: open,
      close: close,
      toggle: toggle,
      destroy: destroy,
      sendMessage: function (text) {
        if (typeof text === "string" && text.trim()) {
          input.value = text;
          sendMessage();
        }
      },
      addBotMessage: function (text) {
        if (typeof text === "string" && text.trim()) {
          pushMessage("bot", text, new Date());
        }
      },
      getHistory: function () {
        return history.slice();
      },
      getAccessMode: function () {
        return accessMode;
      },
      getQueuePosition: function () {
        return queuePosition;
      },
    };
  }

  window.AceChatWidget = {
    create: createWidget,
  };
})();
