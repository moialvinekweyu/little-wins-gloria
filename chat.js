(() => {
  const messageForm = document.getElementById("chat-message-form");
  const composeInput = document.getElementById("chat-compose");
  const statusElement = document.getElementById("chat-status");

  function setStatus(message, kind) {
    statusElement.textContent = message;
    statusElement.className = `chat-status${kind ? ` ${kind}` : ""}`;
  }

  function prepareWhatsAppMessage(kind) {
    const body = composeInput.value.trim();
    if (!body) {
      setStatus("Write a message before opening WhatsApp.", "error");
      composeInput.focus();
      return;
    }

    const message = kind === "surprise" ? `✨ A little surprise for you!\n\n${body}` : body;
    const link = document.createElement("a");
    link.href = `https://wa.me/?text=${encodeURIComponent(message)}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    setStatus("WhatsApp opened. Choose Kyla and tap Send there.");
  }

  messageForm.addEventListener("submit", (event) => {
    event.preventDefault();
    prepareWhatsAppMessage("message");
  });

  document.getElementById("chat-send-surprise").addEventListener("click", () => {
    prepareWhatsAppMessage("surprise");
  });

  composeInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      prepareWhatsAppMessage("message");
    }
  });
})();
