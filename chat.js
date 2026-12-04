(() => {
  const config = window.LITTLE_WINS_CHAT_CONFIG;
  const setupNotice = document.getElementById("chat-not-configured");
  const chatApp = document.getElementById("chat-app");

  if (!config || !config.supabaseUrl || !config.supabaseAnonKey) return;

  setupNotice.hidden = true;
  chatApp.hidden = false;

  const statusElement = document.getElementById("chat-status");
  const namePanel = document.getElementById("chat-auth-panel");
  const inbox = document.getElementById("chat-inbox");
  const nameForm = document.getElementById("chat-name-form");
  const nameInput = document.getElementById("chat-name-input");
  const messageList = document.getElementById("chat-message-list");
  const messageForm = document.getElementById("chat-message-form");
  const composeInput = document.getElementById("chat-compose");
  const sendMessageButton = document.getElementById("chat-send-message");
  const sendSurpriseButton = document.getElementById("chat-send-surprise");
  const toast = document.getElementById("chat-toast");
  const messageById = new Map();
  const displayNames = { alvine: "Alvine", kyla: "Kyla" };
  let supabaseClient;
  let currentName = "";
  let chatChannel;
  let toastTimer;

  function setChatStatus(message, kind) {
    statusElement.textContent = message;
    statusElement.className = `chat-status${kind ? ` ${kind}` : ""}`;
  }

  function loadSupabaseLibrary() {
    if (window.supabase && typeof window.supabase.createClient === "function") {
      return Promise.resolve(window.supabase);
    }

    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.async = true;
      script.onload = () => {
        if (window.supabase && typeof window.supabase.createClient === "function") {
          resolve(window.supabase);
        } else {
          reject(new Error("The Supabase client library did not initialize."));
        }
      };
      script.onerror = () => reject(new Error("Could not load the Supabase client library."));
      document.head.append(script);
    });
  }

  function formatMessageTime(value) {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return "Time unavailable";
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
  }

  function renderMessages() {
    const messages = Array.from(messageById.values())
      .sort((first, second) => Date.parse(first.created_at) - Date.parse(second.created_at))
      .slice(-100);
    messageList.replaceChildren();

    if (messages.length === 0) {
      const empty = document.createElement("div");
      empty.className = "chat-empty";
      empty.textContent = "No messages yet. Send a hello or a little surprise.";
      messageList.append(empty);
      return;
    }

    messages.forEach((message) => {
      const row = document.createElement("div");
      const isMine = message.sender_name === currentName;
      const isSurprise = message.kind === "surprise";
      row.className = `chat-message${isMine ? " mine" : ""}${isSurprise ? " surprise" : ""}`;
      const bubble = document.createElement("article");
      bubble.className = "chat-bubble";
      const meta = document.createElement("div");
      meta.className = "chat-message-meta";
      const sender = document.createElement("span");
      sender.className = "chat-message-sender";
      sender.textContent = message.sender_name;
      const time = document.createElement("time");
      time.textContent = formatMessageTime(message.created_at);
      if (message.created_at) time.dateTime = message.created_at;
      meta.append(sender);
      if (isSurprise) {
        const label = document.createElement("span");
        label.className = "chat-surprise-label";
        label.textContent = "A little surprise";
        meta.append(label);
      }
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

  function showToast(message) {
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 6500);
  }

  function rememberMessage(message, notify) {
    messageById.set(String(message.id), message);
    if (messageById.size > 100) {
      const oldest = Array.from(messageById.values())
        .sort((first, second) => Date.parse(first.created_at) - Date.parse(second.created_at))
        .slice(0, messageById.size - 100);
      oldest.forEach((entry) => messageById.delete(String(entry.id)));
    }
    renderMessages();

    if (notify && message.sender_name !== currentName) {
      const messageType = message.kind === "surprise" ? "sent you a surprise" : "sent you a message";
      const preview = message.body.length > 100 ? `${message.body.slice(0, 97)}...` : message.body;
      showToast(`${message.sender_name} ${messageType}: ${preview}`);
    }
  }

  async function loadMessages() {
    const { data, error } = await supabaseClient
      .from("messages")
      .select("id, sender_name, body, kind, created_at")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      setChatStatus(`Could not load messages: ${error.message}`, "error");
      return;
    }

    (data || []).reverse().forEach((message) => messageById.set(String(message.id), message));
    renderMessages();
  }

  async function connectToChat() {
    if (chatChannel) {
      await supabaseClient.removeChannel(chatChannel);
      chatChannel = null;
    }
    messageById.clear();
    renderMessages();
    setChatStatus("Connecting to the chat...");
    chatChannel = supabaseClient
      .channel("little-wins-name-only-chat")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        if (payload.new) rememberMessage(payload.new, true);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setChatStatus("Connected. New messages and surprises will appear here while this page is open.", "success");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setChatStatus("Live updates are unavailable. Check the Supabase Realtime setup.", "error");
        } else if (status === "CLOSED") {
          setChatStatus("The chat connection closed. Refresh the page to reconnect.", "error");
        }
      });

    await loadMessages();
  }

  async function enterChat(name) {
    currentName = name;
    namePanel.hidden = true;
    inbox.hidden = false;
    document.getElementById("chat-account-name").textContent = `You’re chatting as ${name}`;
    try {
      await connectToChat();
    } catch (error) {
      setChatStatus(`Could not open the chat: ${error.message}`, "error");
    }
  }

  async function sendChatMessage(kind) {
    if (!currentName) return;
    const body = composeInput.value.trim();
    if (!body) {
      composeInput.focus();
      setChatStatus("Write a message before sending it.", "error");
      return;
    }

    sendMessageButton.disabled = true;
    sendSurpriseButton.disabled = true;
    setChatStatus(kind === "surprise" ? "Sending your surprise..." : "Sending your message...");
    try {
      const { data, error } = await supabaseClient
        .from("messages")
        .insert({ sender_name: currentName, body, kind })
        .select("id, sender_name, body, kind, created_at")
        .single();

      if (error) {
        setChatStatus(`Message not sent: ${error.message}`, "error");
        return;
      }

      rememberMessage(data, false);
      composeInput.value = "";
      setChatStatus(kind === "surprise" ? "Your little surprise has been sent ✨" : "Message sent.", "success");
    } catch (error) {
      setChatStatus(`Message not sent: ${error.message}`, "error");
    } finally {
      sendMessageButton.disabled = false;
      sendSurpriseButton.disabled = false;
    }
  }

  nameForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = displayNames[nameInput.value.trim().toLowerCase()];
    if (!name) {
      setChatStatus("Enter either Alvine or Kyla to continue.", "error");
      nameInput.focus();
      return;
    }
    enterChat(name);
  });

  document.getElementById("chat-change-name").addEventListener("click", async () => {
    if (chatChannel) {
      await supabaseClient.removeChannel(chatChannel);
      chatChannel = null;
    }
    currentName = "";
    messageById.clear();
    renderMessages();
    inbox.hidden = true;
    namePanel.hidden = false;
    nameInput.value = "";
    setChatStatus("Enter Alvine or Kyla to continue.");
    nameInput.focus();
  });

  messageForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendChatMessage("message");
  });
  sendSurpriseButton.addEventListener("click", () => sendChatMessage("surprise"));

  setChatStatus("Loading the chat...");
  loadSupabaseLibrary()
    .then((library) => {
      supabaseClient = library.createClient(config.supabaseUrl, config.supabaseAnonKey);
      setChatStatus("Enter Alvine or Kyla to open the chat.");
    })
    .catch((error) => {
      setChatStatus(`Chat setup failed: ${error.message}`, "error");
    });
})();
