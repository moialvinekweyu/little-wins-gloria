(() => {
  const config = window.LITTLE_WINS_CHAT_CONFIG;
  const setupNotice = document.getElementById("chat-not-configured");
  const chatApp = document.getElementById("chat-app");

  if (!config || !config.supabaseUrl || !config.supabaseAnonKey) return;

  setupNotice.hidden = true;
  chatApp.hidden = false;

  const statusElement = document.getElementById("chat-status");
  const authPanel = document.getElementById("chat-auth-panel");
  const inbox = document.getElementById("chat-inbox");
  const authForm = document.getElementById("chat-auth-form");
  const authNameField = document.getElementById("chat-name-field");
  const displayNameInput = document.getElementById("chat-display-name");
  const emailInput = document.getElementById("chat-email");
  const passwordInput = document.getElementById("chat-password");
  const authSubmit = document.getElementById("chat-auth-submit");
  const authModeButton = document.getElementById("chat-auth-mode");
  const authSignOutButton = document.getElementById("chat-auth-sign-out");
  const messageList = document.getElementById("chat-message-list");
  const messageForm = document.getElementById("chat-message-form");
  const composeInput = document.getElementById("chat-compose");
  const sendMessageButton = document.getElementById("chat-send-message");
  const sendSurpriseButton = document.getElementById("chat-send-surprise");
  const messageById = new Map();
  let supabaseClient;
  let currentMember;
  let chatChannel;
  let authMode = "signin";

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
      const isMine = currentMember && message.sender_id === currentMember.id;
      const isSurprise = message.kind === "surprise";
      const row = document.createElement("div");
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

  function rememberMessage(message) {
    messageById.set(String(message.id), message);
    if (messageById.size > 100) {
      const oldest = Array.from(messageById.values())
        .sort((first, second) => Date.parse(first.created_at) - Date.parse(second.created_at))
        .slice(0, messageById.size - 100);
      oldest.forEach((entry) => messageById.delete(String(entry.id)));
    }
    renderMessages();
  }

  async function loadChatMessages() {
    const { data, error } = await supabaseClient
      .from("messages")
      .select("id, sender_id, sender_name, body, kind, created_at")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      setChatStatus(`Could not load messages: ${error.message}`, "error");
      return;
    }

    (data || []).reverse().forEach((message) => messageById.set(String(message.id), message));
    renderMessages();
  }

  async function handleSession(session) {
    if (chatChannel) {
      await supabaseClient.removeChannel(chatChannel);
      chatChannel = null;
    }
    messageById.clear();
    renderMessages();
    currentMember = null;

    const userId = session && session.user ? session.user.id : "";
    if (!userId) {
      authPanel.hidden = false;
      inbox.hidden = true;
      authSignOutButton.hidden = true;
      setChatStatus("Sign in with an approved account to open your private chat.");
      return;
    }

    setChatStatus("Checking access to your private chat...");
    const { data: member, error } = await supabaseClient
      .from("chat_members")
      .select("user_id, display_name")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      authPanel.hidden = false;
      inbox.hidden = true;
      authSignOutButton.hidden = false;
      setChatStatus(`Could not verify chat access: ${error.message}`, "error");
      return;
    }

    if (!member) {
      authPanel.hidden = false;
      inbox.hidden = true;
      authSignOutButton.hidden = false;
      setChatStatus("This account is not approved for the private chat. Ask Alvine to add it.", "error");
      return;
    }

    currentMember = { id: userId, displayName: member.display_name };
    authPanel.hidden = true;
    inbox.hidden = false;
    document.getElementById("chat-account-name").textContent = `Signed in as ${member.display_name}`;
    setChatStatus("Connecting to your private chat...");
    chatChannel = supabaseClient
      .channel("little-wins-private-chat")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        if (payload.new) rememberMessage(payload.new);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setChatStatus("You’re connected. New messages arrive live.", "success");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setChatStatus("Live updates are unavailable. Check the Supabase Realtime setup.", "error");
        } else if (status === "CLOSED") {
          setChatStatus("The live chat connection closed. Refresh the page to reconnect.", "error");
        }
      });

    await loadChatMessages();
  }

  function setAuthMode(mode) {
    authMode = mode;
    const creatingAccount = authMode === "signup";
    authNameField.hidden = !creatingAccount;
    displayNameInput.required = creatingAccount;
    passwordInput.autocomplete = creatingAccount ? "new-password" : "current-password";
    authSubmit.textContent = creatingAccount ? "Create account" : "Sign in";
    authModeButton.textContent = creatingAccount ? "I already have an account" : "Create an account";
  }

  async function sendChatMessage(kind) {
    if (!currentMember) return;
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
        .insert({
          sender_id: currentMember.id,
          sender_name: currentMember.displayName,
          body,
          kind
        })
        .select("id, sender_id, sender_name, body, kind, created_at")
        .single();

      if (error) {
        setChatStatus(`Message not sent: ${error.message}`, "error");
        return;
      }

      rememberMessage(data);
      composeInput.value = "";
      setChatStatus(kind === "surprise" ? "Your little surprise has been sent ✨" : "Message sent.", "success");
    } catch (error) {
      setChatStatus(`Message not sent: ${error.message}`, "error");
    } finally {
      sendMessageButton.disabled = false;
      sendSurpriseButton.disabled = false;
    }
  }

  authModeButton.addEventListener("click", () => {
    setAuthMode(authMode === "signin" ? "signup" : "signin");
  });

  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;
    authSubmit.disabled = true;
    authModeButton.disabled = true;
    setChatStatus(authMode === "signup" ? "Creating your account..." : "Signing in...");

    try {
      if (authMode === "signup") {
        const displayName = displayNameInput.value.trim();
        if (!displayName) {
          setChatStatus("Enter the name you want shown in the chat.", "error");
          displayNameInput.focus();
          return;
        }
        const { data, error } = await supabaseClient.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName },
            emailRedirectTo: `${window.location.origin}${window.location.pathname}`
          }
        });
        if (error) {
          setChatStatus(`Could not create account: ${error.message}`, "error");
        } else if (data.session) {
          setChatStatus("Account created. Checking private chat access...");
        } else {
          setChatStatus("Account created. Check your email to confirm it, then sign in.", "success");
          setAuthMode("signin");
        }
      } else {
        const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (error) setChatStatus(`Could not sign in: ${error.message}`, "error");
      }
    } catch (error) {
      setChatStatus(`Account request failed: ${error.message}`, "error");
    } finally {
      authSubmit.disabled = false;
      authModeButton.disabled = false;
    }
  });

  authSignOutButton.addEventListener("click", async () => {
    const { error } = await supabaseClient.auth.signOut();
    if (error) setChatStatus(`Could not sign out: ${error.message}`, "error");
  });

  document.getElementById("chat-sign-out").addEventListener("click", async () => {
    const { error } = await supabaseClient.auth.signOut();
    if (error) setChatStatus(`Could not sign out: ${error.message}`, "error");
  });

  messageForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendChatMessage("message");
  });
  sendSurpriseButton.addEventListener("click", () => sendChatMessage("surprise"));

  setAuthMode("signin");
  setChatStatus("Connecting to the private chat...");
  loadSupabaseLibrary()
    .then((library) => {
      supabaseClient = library.createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
      });
      supabaseClient.auth.onAuthStateChange((event, session) => {
        if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
          window.setTimeout(() => {
            handleSession(session).catch((error) => {
              setChatStatus(`Could not open private chat: ${error.message}`, "error");
            });
          }, 0);
        }
      });
    })
    .catch((error) => {
      setChatStatus(`Chat setup failed: ${error.message}`, "error");
    });
})();
