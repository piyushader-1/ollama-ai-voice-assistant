document.addEventListener("DOMContentLoaded", () => {
    const micBtn = document.getElementById("micBtn");
    const waveform = document.getElementById("waveform");
    const assistantStateText = document.getElementById("assistantStateText");
    const micStatusPill = document.getElementById("micStatusPill");
    const voiceStatusPill = document.getElementById("voiceStatusPill");

    const liveUserBubble = document.getElementById("liveUserBubble");
    const liveUserText = document.getElementById("liveUserText");
    const liveAiText = document.getElementById("liveAiText");

    const chatForm = document.getElementById("chatForm");
    const textInput = document.getElementById("textInput");
    const historyList = document.getElementById("historyList");
    const clearHistoryBtn = document.getElementById("clearHistoryBtn");
    const focusHistoryBtn = document.getElementById("focusHistoryBtn");
    const historyPanel = document.getElementById("historyPanel");

    const replayBtn = document.getElementById("replayBtn");
    const muteBtn = document.getElementById("muteBtn");
    const toggleVoiceBtn = document.getElementById("toggleVoiceBtn");
    const voiceNavLabel = document.getElementById("voiceNavLabel");
    const stopSpeakBtn = document.getElementById("stopSpeakBtn");

    const ollamaStatusDot = document.getElementById("ollamaStatusDot");
    const ollamaStatusText = document.getElementById("ollamaStatusText");
    const toast = document.getElementById("toast");

    let isListening = false;
    let isMuted = false;
    let lastAiResponse = "";
    let recognition = null;
    let selectedFemaleVoice = null;

    // -----------------------------------------
    // 1. Utility: Toast Notifications
    // -----------------------------------------
    function showToast(message) {
        toast.textContent = message;
        toast.classList.remove("hidden");
        setTimeout(() => toast.classList.add("hidden"), 4000);
    }

    // -----------------------------------------
    // 2. Female Voice Selection (TTS)
    // -----------------------------------------
    function loadFemaleVoice() {
        if (!("speechSynthesis" in window)) return;
        const voices = window.speechSynthesis.getVoices();
        if (!voices.length) return;

        // Priority list of clear female English voices across Windows, macOS & Chrome/Edge
        const preferredNames = [
            "zira", "samantha", "aria", "jenny", "sonia",
            "victoria", "karen", "moira", "tessa", "veena",
            "google us english", "female"
        ];

        for (const name of preferredNames) {
            const match = voices.find((v) =>
                v.name.toLowerCase().includes(name)
            );
            if (match) {
                selectedFemaleVoice = match;
                return;
            }
        }

        // Fallback to any English voice
        selectedFemaleVoice = voices.find((v) => v.lang.startsWith("en")) || voices[0];
    }

    if ("speechSynthesis" in window) {
        loadFemaleVoice();
        window.speechSynthesis.onvoiceschanged = loadFemaleVoice;
    }

    function speakText(text) {
        if (isMuted || !("speechSynthesis" in window) || !text) return;

        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);

        if (selectedFemaleVoice) {
            utterance.voice = selectedFemaleVoice;
        }
        utterance.rate = 1.0;
        utterance.pitch = 1.08;

        utterance.onstart = () => {
            waveform.classList.add("active");
            voiceStatusPill.classList.add("active");
            voiceStatusPill.innerHTML = '<span class="dot"></span> Speaking...';
            stopSpeakBtn.disabled = false;
            assistantStateText.textContent = "Speaking response...";
        };

        utterance.onend = () => {
            waveform.classList.remove("active");
            voiceStatusPill.classList.remove("active");
            voiceStatusPill.innerHTML = '<span class="dot"></span> Speaker Ready';
            stopSpeakBtn.disabled = true;
            assistantStateText.textContent = "Click the microphone or press Spacebar to speak";
        };

        utterance.onerror = () => {
            waveform.classList.remove("active");
            voiceStatusPill.classList.remove("active");
            stopSpeakBtn.disabled = true;
        };

        window.speechSynthesis.speak(utterance);
    }

    // -----------------------------------------
    // 3. Speech-to-Text (STT) Setup
    // -----------------------------------------
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.lang = "en-US";
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
            isListening = true;
            micBtn.classList.add("listening");
            waveform.classList.add("active");
            micStatusPill.classList.add("active");
            micStatusPill.innerHTML = '<span class="dot"></span> Listening...';
            assistantStateText.textContent = "Listening to your voice...";
        };

        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            sendMessage(transcript);
        };

        recognition.onerror = (event) => {
            if (event.error !== "no-speech") {
                showToast(`Microphone error: ${event.error}`);
            }
        };

        recognition.onend = () => {
            isListening = false;
            micBtn.classList.remove("listening");
            waveform.classList.remove("active");
            micStatusPill.classList.remove("active");
            micStatusPill.innerHTML = '<span class="dot"></span> Mic Ready';
        };
    } else {
        assistantStateText.textContent = "Voice input not supported in this browser. Use Chrome or Edge.";
    }

    function toggleListening() {
        if (!recognition) {
            showToast("Please use Google Chrome or Microsoft Edge for voice input.");
            return;
        }
        window.speechSynthesis.cancel();
        if (isListening) {
            recognition.stop();
        } else {
            recognition.start();
        }
    }

    // -----------------------------------------
    // 4. Send Message to Flask Backend
    // -----------------------------------------
    async function sendMessage(message) {
        const cleanMsg = message.trim();
        if (!cleanMsg) return;

        window.speechSynthesis.cancel();
        liveUserBubble.classList.remove("hidden");
        liveUserText.textContent = cleanMsg;
        liveAiText.textContent = "Thinking with Qwen 2.5 1.5B...";
        assistantStateText.textContent = "Generating local AI response...";
        micBtn.classList.add("thinking");
        textInput.value = "";

        try {
            const response = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: cleanMsg }),
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || "Failed to get response from Ollama.");
            }

            lastAiResponse = data.ai_response;
            liveAiText.textContent = data.ai_response;
            replayBtn.disabled = false;

            // Reload history sidebar from SQLite
            await loadHistory();

            // Speak answer automatically after AI response is ready
            speakText(data.ai_response);
        } catch (err) {
            liveAiText.textContent = `Error: ${err.message}`;
            showToast(err.message);
            assistantStateText.textContent = "Check that Ollama is running locally.";
        } finally {
            micBtn.classList.remove("thinking");
        }
    }

    // -----------------------------------------
    // 5. History & Ollama Status
    // -----------------------------------------
    async function checkStatus() {
        try {
            const res = await fetch("/api/status");
            const data = await res.json();

            if (data.connected && data.model_available) {
                ollamaStatusDot.className = "status-dot online";
                ollamaStatusText.textContent = "Online • Local Ready";
            } else if (data.connected && !data.model_available) {
                ollamaStatusDot.className = "status-dot offline";
                ollamaStatusText.textContent = "Model missing (pull qwen2.5:1.5b)";
            } else {
                ollamaStatusDot.className = "status-dot offline";
                ollamaStatusText.textContent = "Ollama Offline";
            }
        } catch {
            ollamaStatusDot.className = "status-dot offline";
            ollamaStatusText.textContent = "Backend Disconnected";
        }
    }

    async function loadHistory() {
        try {
            const res = await fetch("/api/history");
            const data = await res.json();
            const items = data.conversations || [];

            if (!items.length) {
                historyList.innerHTML = '<p class="empty-history">No conversations yet.</p>';
                return;
            }

            historyList.innerHTML = "";
            items.forEach((item) => {
                const div = document.createElement("div");
                div.className = "history-item";
                div.innerHTML = `
                    <div class="history-item-top">
                        <span class="history-time">${item.timestamp}</span>
                        <button class="delete-item-btn" data-id="${item.id}" title="Delete">✕</button>
                    </div>
                    <div class="history-q">${escapeHtml(item.user_message)}</div>
                    <div class="history-a">${escapeHtml(item.ai_response)}</div>
                `;

                div.addEventListener("click", (e) => {
                    if (e.target.classList.contains("delete-item-btn")) return;
                    liveUserBubble.classList.remove("hidden");
                    liveUserText.textContent = item.user_message;
                    liveAiText.textContent = item.ai_response;
                    lastAiResponse = item.ai_response;
                    replayBtn.disabled = false;
                });

                const delBtn = div.querySelector(".delete-item-btn");
                delBtn.addEventListener("click", async (e) => {
                    e.stopPropagation();
                    await deleteSingleConversation(item.id);
                });

                historyList.appendChild(div);
            });
        } catch {
            showToast("Failed to load conversation history.");
        }
    }

    async function deleteSingleConversation(id) {
        try {
            await fetch(`/api/history/${id}`, { method: "DELETE" });
            await loadHistory();
        } catch {
            showToast("Could not delete conversation.");
        }
    }

    function escapeHtml(text) {
        const div = document.createElement("div");
        div.textContent = text;
        return div.innerHTML;
    }

    // -----------------------------------------
    // 6. Event Listeners
    // -----------------------------------------
    micBtn.addEventListener("click", toggleListening);

    chatForm.addEventListener("submit", (e) => {
        e.preventDefault();
        sendMessage(textInput.value);
    });

    document.querySelectorAll(".suggestion-card").forEach((card) => {
        card.addEventListener("click", () => {
            sendMessage(card.dataset.prompt);
        });
    });

    replayBtn.addEventListener("click", () => {
        if (lastAiResponse) speakText(lastAiResponse);
    });

    function toggleMute() {
        isMuted = !isMuted;
        const label = isMuted ? "🔇 Muted" : "🔊 Voice On";
        muteBtn.textContent = label;
        voiceNavLabel.textContent = isMuted ? "Voice: OFF" : "Voice: ON";
        if (isMuted && "speechSynthesis" in window) {
            window.speechSynthesis.cancel();
        }
    }

    muteBtn.addEventListener("click", toggleMute);
    toggleVoiceBtn.addEventListener("click", toggleMute);

    stopSpeakBtn.addEventListener("click", () => {
        if ("speechSynthesis" in window) {
            window.speechSynthesis.cancel();
        }
    });

    clearHistoryBtn.addEventListener("click", async () => {
        if (!confirm("Clear all conversation history?")) return;
        await fetch("/api/history", { method: "DELETE" });
        await loadHistory();
    });

    focusHistoryBtn.addEventListener("click", () => {
        historyPanel.scrollIntoView({ behavior: "smooth" });
    });

    // Spacebar shortcut to trigger mic (when not typing in the input box)
    document.addEventListener("keydown", (e) => {
        if (e.code === "Space" && document.activeElement !== textInput) {
            e.preventDefault();
            toggleListening();
        }
    });

    // Initial load
    checkStatus();
    loadHistory();
});