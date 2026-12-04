(() => {
  const MESSAGE_STORAGE_KEY = "little-wins-local-chat-v1";
  const NAME_STORAGE_KEY = "little-wins-local-chat-name-v1";
  const MAX_MESSAGES = 200;
  const messageList = document.getElementById("chat-message-list");
  const messageForm = document.getElementById("chat-message-form");
  const senderInput = document.getElementById("chat-sender");
  const composeInput = document.getElementById("chat-compose");
  const statusElement = document.getElementById("chat-status");
  const toast = document.getElementById("chat-toast");
  let messages = [];
  let toastTimer;

  function setStatus(message, kind) {
    statusElement.textContent = message;
    statusElement.className = `chat-status${kind ? ` ${kind}` : ""}`;
  }

  function isValidMessage(message) {
    return message
      && typeof message.id === "string"
      && (message.sender === "Alvine" || message.sender === "Kyla")
      && typeof message.body === "string"
      && message.body.trim().length > 0
      && message.body.length <= 1000
      && (message.kind === "message" || message.kind === "surprise")
      && typeof message.createdAt === "string"
      && !Number.isNaN(Date.parse(message.createdAt));
  }

  function readMessages(value) {
    if (!value) return [];
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) throw new TypeError("Saved chat data is not a message list.");
    return parsed.filter(isValidMessage).slice(-MAX_MESSAGES);
  }

  function loadMessages() {
    try {
      return readMessages(localStorage.getItem(MESSAGE_STORAGE_KEY));
    } catch (error) {
      console.error("Could not load saved chat messages:", error);
      setStatus("Couldn't load saved messages in this browser.", "error");
      return [];
    }
  }

  function formatMessageTime(value) {
    return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(value));
  }

  function renderMessages() {
    messageList.replaceChildren();
    const orderedMessages = messages.slice().sort((first, second) => Date.parse(first.createdAt) - Date.parse(second.createdAt));

    if (orderedMessages.length === 0) {
      const empty = document.createElement("div");
      empty.className = "chat-empty";
      empty.textContent = "No messages yet. Send a hello or a little surprise to start your conversation.";
      messageList.append(empty);
      return;
    }

    orderedMessages.forEach((message) => {
      const row = document.createElement("div");
      const isMine = message.sender === senderInput.value;
      const isSurprise = message.kind === "surprise";
      row.className = `chat-message${isMine ? " mine" : ""}${isSurprise ? " surprise" : ""}`;

      const bubble = document.createElement("article");
      bubble.className = "chat-bubble";
      const meta = document.createElement("div");
      meta.className = "chat-message-meta";
      const sender = document.createElement("span");
      sender.className = "chat-message-sender";
      sender.textContent = message.sender;
      meta.append(sender);

      if (isSurprise) {
        const label = document.createElement("span");
        label.className = "chat-surprise-label";
        label.textContent = "A little surprise";
        meta.append(label);
      }

      const time = document.createElement("time");
      time.dateTime = message.createdAt;
      time.textContent = formatMessageTime(message.createdAt);
      meta.append(time);

      const body = document.createElement("div");
      body.className = "chat-message-body";
      body.textContent = message.body;
      bubble.append(meta, body);
      row.append(bubble);
      messageList.append(row);
    });

    messageList.scrollTop = messageList.scrollHeight;
  }

  function saveMessages() {
    try {
      localStorage.setItem(MESSAGE_STORAGE_KEY, JSON.stringify(messages));
      return true;
    } catch (error) {
      console.error("Could not save chat messages on this device:", error);
      setStatus("Message is shown, but couldn't be saved in this browser.", "error");
      return false;
    }
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 5000);
  }

  function sendMessage(kind) {
    const body = composeInput.value.trim();
    if (!body) {
      setStatus("Type a message before sending it.", "error");
      composeInput.focus();
      return;
    }

    messages.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      sender: senderInput.value,
      body,
      kind,
      createdAt: new Date().toISOString()
    });
    messages = messages.slice(-MAX_MESSAGES);
    renderMessages();
    composeInput.value = "";
    if (saveMessages()) {
      setStatus(kind === "surprise" ? "Your little surprise is saved on this device ✨" : "Message saved on this device.");
    }
    composeInput.focus();
  }

  function loadSender() {
    try {
      const savedName = localStorage.getItem(NAME_STORAGE_KEY);
      if (savedName === "Alvine" || savedName === "Kyla") senderInput.value = savedName;
    } catch (error) {
      console.error("Could not load the saved chat name:", error);
      setStatus("Couldn't remember your name in this browser.", "error");
    }
  }

  senderInput.addEventListener("change", () => {
    renderMessages();
    try {
      localStorage.setItem(NAME_STORAGE_KEY, senderInput.value);
    } catch (error) {
      console.error("Could not save the selected chat name:", error);
      setStatus("Your name changed, but couldn't be saved in this browser.", "error");
    }
  });

  messageForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage("message");
  });

  document.getElementById("chat-send-surprise").addEventListener("click", () => sendMessage("surprise"));

  composeInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      sendMessage("message");
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === NAME_STORAGE_KEY && (event.newValue === "Alvine" || event.newValue === "Kyla")) {
      senderInput.value = event.newValue;
      renderMessages();
      return;
    }

    if (event.key !== MESSAGE_STORAGE_KEY) return;
    try {
      const previousIds = new Set(messages.map((message) => message.id));
      messages = readMessages(event.newValue);
      renderMessages();
      const incoming = messages.find((message) => !previousIds.has(message.id) && message.sender !== senderInput.value);
      if (incoming) {
        const type = incoming.kind === "surprise" ? "a surprise" : "a message";
        showToast(`${incoming.sender} sent ${type}: ${incoming.body}`);
      }
    } catch (error) {
      console.error("Could not update chat from another browser tab:", error);
      setStatus("Couldn't refresh messages from another tab.", "error");
    }
  });

  loadSender();
  messages = loadMessages();
  renderMessages();
})();
