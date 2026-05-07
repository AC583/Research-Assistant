const API_URL = 'http://localhost:8000/summarize';
const STORAGE_KEY = 'research_assistant_history';

class ResearchAssistant {
  constructor() {
    this.currentUrl = '';
    this.pdfText = '';
    this.conversationHistory = [];
    this.isLoading = false;

    this.initElements();
    this.initEventListeners();
    this.loadHistory();
    this.detectCurrentTab();
  }

  initElements() {
    this.messagesContainer = document.getElementById('messagesContainer');
    this.messageInput = document.getElementById('messageInput');
    this.sendBtn = document.getElementById('sendBtn');
    this.pdfStatus = document.getElementById('pdfStatus');
    this.pdfUrlEl = document.getElementById('pdfUrl');
    this.welcomeHint = document.getElementById('welcomeHint');
    this.typingIndicator = document.getElementById('typingIndicator');
    this.clearChatBtn = document.getElementById('clearChatBtn');
    this.closePanelBtn = document.getElementById('closePanelBtn');
  }

  initEventListeners() {
    this.sendBtn.addEventListener('click', () => this.sendMessage());
    this.messageInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    this.messageInput.addEventListener('input', () => {
      this.autoResizeTextarea();
      this.updateSendButton();
    });

    this.clearChatBtn.addEventListener('click', () => this.clearChat());
    this.closePanelBtn.addEventListener('click', () => this.closePanel());
  }

  async detectCurrentTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      this.currentUrl = tab.url || '';

      if (this.isPdfUrl(this.currentUrl)) {
        this.pdfUrlEl.textContent = this.currentUrl.split('/').pop() || this.currentUrl;
        this.pdfStatus.querySelector('.status-icon').classList.add('active');
        this.welcomeHint.textContent = 'PDF detected! Ask me to summarize it.';
        this.enableInput(true);
      } else {
        this.pdfUrlEl.textContent = 'Not a PDF - navigate to a research paper';
        this.welcomeHint.textContent = 'Navigate to a PDF to get started.';
        this.enableInput(false);
      }
    } catch (err) {
      console.error('Error detecting tab:', err);
      this.pdfUrlEl.textContent = 'Could not detect current tab';
    }
  }

  isPdfUrl(url) {
    if (!url) return false;
    const lower = url.toLowerCase();
    return lower.endsWith('.pdf') ||
           lower.includes('.pdf?') ||
           lower.includes('/pdf/') ||
           lower.includes('arxiv.org/pdf') ||
           lower.includes('researchgate.net/publication') ||
           lower.includes('scholar.google') && lower.includes('.pdf');
  }

  enableInput(enabled) {
    this.messageInput.disabled = !enabled;
    this.sendBtn.disabled = !enabled;
    this.messageInput.placeholder = enabled
      ? 'Ask follow-up questions...'
      : 'Navigate to a PDF to start chatting';
  }

  autoResizeTextarea() {
    this.messageInput.style.height = 'auto';
    this.messageInput.style.height = Math.min(this.messageInput.scrollHeight, 120) + 'px';
  }

  updateSendButton() {
    const hasText = this.messageInput.value.trim().length > 0;
    this.sendBtn.disabled = !hasText || this.isLoading || !this.isPdfUrl(this.currentUrl);
  }

  async sendMessage() {
    if (this.isLoading) return;

    const message = this.messageInput.value.trim();
    if (!message || !this.isPdfUrl(this.currentUrl)) return;

    this.addUserMessage(message);
    this.messageInput.value = '';
    this.autoResizeTextarea();
    this.updateSendButton();
    this.showTyping(true);

    this.isLoading = true;

    try {
      const conversationContext = this.buildContext();
      const response = await this.callAPI(message, conversationContext);
      this.addBotMessage(response);
    } catch (err) {
      this.addErrorMessage(err.message);
    } finally {
      this.isLoading = false;
      this.showTyping(false);
      this.updateSendButton();
    }
  }

  buildContext() {
    if (this.conversationHistory.length === 0) return null;

    const recentMessages = this.conversationHistory.slice(-6);
    const context = [];

    for (const msg of recentMessages) {
      context.push({
        role: msg.role,
        content: msg.content.substring(0, 500)
      });
    }

    return context;
  }

  async callAPI(message, conversationContext) {
    const payload = {
      pdf_url: this.currentUrl,
      user_query: message,
      conversation_history: conversationContext
    };

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || `Server error: ${response.status}`);
    }

    const data = await response.json();
    return data.summary;
  }

  addUserMessage(text) {
    this.conversationHistory.push({ role: 'user', content: text });
    this.renderMessage(text, 'user');
    this.saveHistory();
  }

  addBotMessage(text) {
    this.conversationHistory.push({ role: 'assistant', content: text });
    this.renderMessage(text, 'bot');
    this.saveHistory();
  }

  addErrorMessage(errorText) {
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.textContent = `Error: ${errorText}`;
    this.messagesContainer.appendChild(errorDiv);
    this.scrollToBottom();
  }

  renderMessage(text, role) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;

    const avatarSvg = role === 'user'
      ? '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>'
      : '<path d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>';

    messageDiv.innerHTML = `
      <div class="message-avatar">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          ${avatarSvg}
        </svg>
      </div>
      <div class="message-content">
        <div class="message-bubble">${this.formatMessage(text)}</div>
      </div>
    `;

    if (role === 'bot') {
      const contentDiv = messageDiv.querySelector('.message-bubble');
      contentDiv.classList.add('streaming');
      this.typewriterEffect(contentDiv, text, () => {
        contentDiv.classList.remove('streaming');
      });
    }

    this.messagesContainer.appendChild(messageDiv);
    this.scrollToBottom();
  }

  formatMessage(text) {
    const paragraphs = text.split('\n\n');
    return paragraphs.map(p => `<p>${this.escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('');
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  typewriterEffect(element, text, callback) {
    element.innerHTML = '';
    let index = 0;
    const speed = 15;

    const formatted = this.formatMessage(text);
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = formatted;
    const plainText = tempDiv.textContent;

    const interval = setInterval(() => {
      if (index < plainText.length) {
        element.innerHTML = this.formatMessage(plainText.substring(0, index + 1));
        index++;
        this.scrollToBottom();
      } else {
        clearInterval(interval);
        if (callback) callback();
      }
    }, speed);
  }

  showTyping(show) {
    this.typingIndicator.classList.toggle('visible', show);
    if (show) this.scrollToBottom();
  }

  scrollToBottom() {
    this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
  }

  saveHistory() {
    const data = {
      url: this.currentUrl,
      history: this.conversationHistory
    };
    chrome.storage.local.set({ [STORAGE_KEY]: data }).catch(console.error);
  }

  async loadHistory() {
    try {
      const data = await chrome.storage.local.get(STORAGE_KEY);
      if (data[STORAGE_KEY]) {
        const { url, history } = data[STORAGE_KEY];

        if (url === this.currentUrl && history && history.length > 0) {
          this.conversationHistory = history;
          this.welcomeHint.textContent = 'Continuing previous conversation';

          for (const msg of history) {
            this.renderMessage(msg.content, msg.role);
          }
        }
      }
    } catch (err) {
      console.error('Error loading history:', err);
    }
  }

  clearChat() {
    this.conversationHistory = [];
    chrome.storage.local.remove(STORAGE_KEY).catch(console.error);

    this.messagesContainer.innerHTML = `
      <div class="welcome-message" id="welcomeMessage">
        <div class="bot-avatar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
          </svg>
        </div>
        <div class="welcome-content">
          <p>Welcome! I'll help you understand research papers.</p>
          <p id="welcomeHint">${this.isPdfUrl(this.currentUrl) ? 'PDF detected! Ask me to summarize it.' : 'Navigate to a PDF to get started.'}</p>
        </div>
      </div>
    `;
  }

  closePanel() {
    window.close();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new ResearchAssistant();
});