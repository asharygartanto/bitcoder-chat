(function () {
  'use strict';

  const API = '/api';
  const GUEST_LIMIT = 5;

  let user = null;
  let currentSessionId = null;
  let sessions = [];
  let isStreaming = false;
  let abortController = null;
  let guestMessages = [];
  let guestUsedCount = 0;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const messagesEl = $('#messages');
  const welcomeEl = $('#welcome');
  const inputEl = $('#message-input');
  const btnSend = $('#btn-send');
  const btnStop = $('#btn-stop');
  const btnNewChat = $('#btn-new-chat');
  const btnToggleSidebar = $('#btn-toggle-sidebar');
  const sidebar = $('#sidebar');
  const sidebarOverlay = $('#sidebar-overlay');
  const chatHistory = $('#chat-history');
  const sidebarAuth = $('#sidebar-auth');
  const userInfoEl = $('#user-info');
  const loginModal = $('#login-modal');
  const guestLimitBadge = $('#guest-limit-badge');
  const guestLimitText = $('#guest-limit-text');
  const chatView = $('#chat-view');
  const usageView = $('#usage-view');
  const btnUsage = $('#btn-usage');
  const btnBackChat = $('#btn-back-chat');
  const usagePeriod = $('#usage-period');
  const customDateRange = $('#custom-date-range');
  const usageFrom = $('#usage-from');
  const usageTo = $('#usage-to');
  const btnRefreshUsage = $('#btn-refresh-usage');
  const usageContent = $('#usage-content');

  function init() {
    checkAuth();
    bindEvents();
  }

  async function checkAuth() {
    try {
      const res = await fetch(`${API}/auth/me`, { credentials: 'include' });
      if (res.ok) {
        user = await res.json();
      }
    } catch {
      user = null;
    }
    renderAuth();
    updateGuestUI();
    if (user) {
      await loadSessions();
      btnUsage.style.display = '';
    } else {
      await fetchGuestRemaining();
    }
  }

  async function fetchGuestRemaining() {
    try {
      const res = await fetch(`${API}/ai/guest/remaining`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        guestUsedCount = GUEST_LIMIT - data.remaining;
        updateGuestUI();
      }
    } catch {
      // silent
    }
  }

  function updateGuestUI() {
    if (user) {
      guestLimitBadge.style.display = 'none';
      return;
    }

    const remaining = GUEST_LIMIT - guestUsedCount;

    if (remaining <= 0) {
      guestLimitBadge.style.display = 'inline-flex';
      guestLimitBadge.className = 'guest-limit-badge danger';
      guestLimitText.textContent = 'Batas pertanyaan habis';
      inputEl.placeholder = 'Login untuk melanjutkan...';
      inputEl.disabled = true;
      btnSend.disabled = true;
    } else if (remaining <= 2) {
      guestLimitBadge.style.display = 'inline-flex';
      guestLimitBadge.className = 'guest-limit-badge warning';
      guestLimitText.textContent = `${remaining} pertanyaan tersisa`;
      inputEl.disabled = false;
      inputEl.placeholder = 'Ketik pesan...';
    } else {
      guestLimitBadge.style.display = 'inline-flex';
      guestLimitBadge.className = 'guest-limit-badge';
      guestLimitText.textContent = `${remaining} pertanyaan tersisa`;
      inputEl.disabled = false;
      inputEl.placeholder = 'Ketik pesan...';
    }
  }

  function showLoginModal() {
    loginModal.classList.remove('hidden');
  }

  function hideLoginModal() {
    loginModal.classList.add('hidden');
  }

  function renderAuth() {
    if (user) {
      sidebarAuth.innerHTML = '';
      userInfoEl.innerHTML = `
        <img class="user-avatar" src="${escapeHtml(user.avatar || '')}" alt="" onerror="this.style.display='none'">
        <span class="user-name">${escapeHtml(user.name || user.email)}</span>
        <button class="btn-logout" id="btn-logout" title="Logout">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
          </svg>
        </button>
      `;
      const btnLogout = $('#btn-logout');
      if (btnLogout) btnLogout.addEventListener('click', logout);
    } else {
      sidebarAuth.innerHTML = `
        <button class="btn-google-login" id="btn-google">
          <svg viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
          Login dengan Google
        </button>
      `;
      userInfoEl.innerHTML = '';
      const btnGoogle = $('#btn-google');
      if (btnGoogle) {
        btnGoogle.addEventListener('click', () => {
          window.location.href = `${API}/auth/google`;
        });
      }
    }
  }

  async function logout() {
    await fetch(`${API}/auth/logout`, { credentials: 'include' });
    user = null;
    currentSessionId = null;
    sessions = [];
    guestMessages = [];
    guestUsedCount = 0;
    renderAuth();
    renderHistory();
    showWelcome();
    updateGuestUI();
    btnUsage.style.display = 'none';
    showChatView();
    await fetchGuestRemaining();
  }

  function bindEvents() {
    btnSend.addEventListener('click', handleSend);
    btnStop.addEventListener('click', stopStreaming);
    btnNewChat.addEventListener('click', newChat);
    btnToggleSidebar.addEventListener('click', toggleSidebar);
    sidebarOverlay.addEventListener('click', closeSidebar);

    inputEl.addEventListener('input', () => {
      inputEl.style.height = 'auto';
      inputEl.style.height = Math.min(inputEl.scrollHeight, 200) + 'px';
      btnSend.disabled = !inputEl.value.trim() || (!user && guestUsedCount >= GUEST_LIMIT);
    });

    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (inputEl.value.trim() && !isStreaming) {
          handleSend();
        }
      }
    });

    $$('.welcome-card').forEach((card) => {
      card.addEventListener('click', () => {
        const prompt = card.dataset.prompt;
        if (prompt) {
          inputEl.value = prompt;
          inputEl.dispatchEvent(new Event('input'));
          handleSend();
        }
      });
    });

    $('#modal-btn-google').addEventListener('click', () => {
      window.location.href = `${API}/auth/google`;
    });

    $('#modal-btn-close').addEventListener('click', hideLoginModal);

    loginModal.addEventListener('click', (e) => {
      if (e.target === loginModal) hideLoginModal();
    });

    btnUsage.addEventListener('click', showUsageView);
    btnBackChat.addEventListener('click', showChatView);
    btnRefreshUsage.addEventListener('click', loadUsageData);

    usagePeriod.addEventListener('change', () => {
      if (usagePeriod.value === 'custom') {
        customDateRange.classList.remove('hidden');
      } else {
        customDateRange.classList.add('hidden');
      }
    });
  }

  function toggleSidebar() {
    sidebar.classList.toggle('open');
    sidebarOverlay.classList.toggle('open');
  }

  function closeSidebar() {
    sidebar.classList.remove('open');
    sidebarOverlay.classList.remove('open');
  }

  function newChat() {
    currentSessionId = null;
    guestMessages = [];
    showWelcome();
    highlightActiveSession();
    closeSidebar();
  }

  function showWelcome() {
    messagesEl.innerHTML = '';
    messagesEl.appendChild(welcomeEl);
    welcomeEl.style.display = 'flex';
  }

  function hideWelcome() {
    if (welcomeEl.parentNode === messagesEl) {
      messagesEl.removeChild(welcomeEl);
    }
    welcomeEl.style.display = 'none';
  }

  function showChatView() {
    chatView.classList.remove('hidden');
    usageView.classList.add('hidden');
  }

  function showUsageView() {
    chatView.classList.add('hidden');
    usageView.classList.remove('hidden');
    closeSidebar();
    loadUsageData();
  }

  async function loadUsageData() {
    usageContent.innerHTML = '<div class="usage-loading">Memuat data...</div>';

    const period = usagePeriod.value;
    let url = `${API}/usage/me?period=${period}`;

    if (period === 'custom') {
      const from = usageFrom.value;
      const to = usageTo.value;
      if (!from || !to) {
        usageContent.innerHTML = '<div class="usage-empty">Pilih tanggal mulai dan akhir</div>';
        return;
      }
      url += `&from=${from}&to=${to}`;
    }

    try {
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed');
      const data = await res.json();
      renderUsageData(data);
    } catch {
      usageContent.innerHTML = '<div class="usage-empty">Gagal memuat data penggunaan</div>';
    }
  }

  function renderUsageData(data) {
    const s = data.summary;
    const periodLabels = { day: 'Hari Ini', week: '7 Hari Terakhir', month: 'Bulan Ini', custom: 'Kustom' };

    let html = `
      <div class="usage-summary">
        <div class="usage-card">
          <div class="usage-card-label">Total Permintaan</div>
          <div class="usage-card-value">${s.totalRequests.toLocaleString('id-ID')}</div>
        </div>
        <div class="usage-card">
          <div class="usage-card-label">Total Token</div>
          <div class="usage-card-value primary">${s.totalTokens.toLocaleString('id-ID')}</div>
        </div>
        <div class="usage-card">
          <div class="usage-card-label">Prompt Token</div>
          <div class="usage-card-value">${s.totalPromptTokens.toLocaleString('id-ID')}</div>
        </div>
        <div class="usage-card">
          <div class="usage-card-label">Completion Token</div>
          <div class="usage-card-value">${s.totalCompletionTokens.toLocaleString('id-ID')}</div>
        </div>
      </div>
    `;

    if (data.dailyBreakdown && data.dailyBreakdown.length > 0) {
      html += `<h3 class="usage-section-title">Penggunaan Harian (${periodLabels[data.period] || data.period})</h3>`;
      html += `
        <div class="usage-table-wrap">
          <table class="usage-table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th class="num">Permintaan</th>
                <th class="num">Prompt</th>
                <th class="num">Completion</th>
                <th class="num">Total Token</th>
              </tr>
            </thead>
            <tbody>
      `;

      for (const d of data.dailyBreakdown) {
        const date = new Date(d.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
        html += `
          <tr>
            <td>${date}</td>
            <td class="num">${d.requests}</td>
            <td class="num">${d.promptTokens.toLocaleString('id-ID')}</td>
            <td class="num">${d.completionTokens.toLocaleString('id-ID')}</td>
            <td class="num">${d.totalTokens.toLocaleString('id-ID')}</td>
          </tr>
        `;
      }

      html += '</tbody></table></div>';
    }

    if (data.details && data.details.length > 0) {
      html += `<h3 class="usage-section-title">Detail Penggunaan</h3>`;
      html += `
        <div class="usage-table-wrap">
          <table class="usage-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Model</th>
                <th class="num">Prompt</th>
                <th class="num">Completion</th>
                <th class="num">Total</th>
              </tr>
            </thead>
            <tbody>
      `;

      for (const d of data.details.slice(0, 100)) {
        const time = new Date(d.createdAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        html += `
          <tr>
            <td>${time}</td>
            <td>${escapeHtml(d.model)}</td>
            <td class="num">${d.promptTokens.toLocaleString('id-ID')}</td>
            <td class="num">${d.completionTokens.toLocaleString('id-ID')}</td>
            <td class="num">${d.totalTokens.toLocaleString('id-ID')}</td>
          </tr>
        `;
      }

      html += '</tbody></table></div>';
    }

    if (s.totalRequests === 0) {
      html = '<div class="usage-empty">Belum ada data penggunaan untuk periode ini</div>';
    }

    usageContent.innerHTML = html;
  }

  async function handleSend() {
    const content = inputEl.value.trim();
    if (!content || isStreaming) return;

    if (!user && guestUsedCount >= GUEST_LIMIT) {
      showLoginModal();
      return;
    }

    inputEl.value = '';
    inputEl.style.height = 'auto';
    btnSend.disabled = true;
    hideWelcome();

    if (user) {
      await handleAuthedChat(content);
    } else {
      await handleGuestChat(content);
    }
  }

  async function handleAuthedChat(content) {
    if (!currentSessionId) {
      try {
        const res = await fetch(`${API}/chat/sessions`, {
          method: 'POST',
          credentials: 'include',
        });
        if (!res.ok) throw new Error('Failed to create session');
        const session = await res.json();
        currentSessionId = session.id;
        sessions.unshift({ id: session.id, title: 'New Chat', updatedAt: new Date().toISOString(), _count: { messages: 0 } });
        renderHistory();
      } catch {
        showToast('Gagal membuat sesi chat');
        return;
      }
    }

    appendMessage('user', content);
    const assistantMsgEl = appendMessage('assistant', '', true);

    isStreaming = true;
    btnSend.classList.add('hidden');
    btnStop.classList.remove('hidden');

    try {
      abortController = new AbortController();

      const response = await fetch(`${API}/chat/sessions/${currentSessionId}/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ content }),
        signal: abortController.signal,
      });

      if (!response.ok) throw new Error(`API error: ${response.status}`);

      let fullContent = '';
      await readSSEStream(response, (parsed) => {
        if (parsed.type === 'search_status') {
          showSearchIndicator(assistantMsgEl, parsed.data);
        }
        if (parsed.type === 'chunk' && parsed.data) {
          removeSearchIndicator(assistantMsgEl);
          fullContent += parsed.data;
          updateAssistantContent(assistantMsgEl, fullContent);
        }
        if (parsed.type === 'assistant_message') {
          removeSearchIndicator(assistantMsgEl);
          updateAssistantContent(assistantMsgEl, parsed.data.content);
        }
        if (parsed.type === 'error') {
          showToast(parsed.data || 'Stream error');
        }
      });

      await loadSessions();
    } catch (err) {
      if (err.name !== 'AbortError') {
        showToast('Terjadi kesalahan. Silakan coba lagi.');
        setAssistantError(assistantMsgEl);
      }
    } finally {
      isStreaming = false;
      abortController = null;
      btnStop.classList.add('hidden');
      btnSend.classList.remove('hidden');
      btnSend.disabled = !inputEl.value.trim();
    }
  }

  async function handleGuestChat(content) {
    guestMessages.push({ role: 'user', content });
    appendMessage('user', content);

    const assistantMsgEl = appendMessage('assistant', '', true);
    isStreaming = true;
    btnSend.classList.add('hidden');
    btnStop.classList.remove('hidden');

    try {
      abortController = new AbortController();
      const response = await fetch(`${API}/ai/guest/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ messages: guestMessages }),
        signal: abortController.signal,
      });

      if (response.status === 429) {
        guestUsedCount = GUEST_LIMIT;
        updateGuestUI();
        showLoginModal();
        removeLastMessage();
        removeLastMessage();
        return;
      }

      if (!response.ok) {
        const fallback = await fetch(`${API}/ai/guest/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ messages: guestMessages }),
        });

        if (fallback.status === 429) {
          guestUsedCount = GUEST_LIMIT;
          updateGuestUI();
          showLoginModal();
          removeLastMessage();
          removeLastMessage();
          return;
        }

        const data = await fallback.json();
        if (data.content) {
          updateAssistantContent(assistantMsgEl, data.content);
          guestMessages.push({ role: 'assistant', content: data.content });
          guestUsedCount++;
          updateGuestUI();
        } else {
          throw new Error('No content');
        }
      } else {
        let fullContent = '';
        await readSSEStream(response, (parsed) => {
          if (parsed.type === 'search_status') {
            showSearchIndicator(assistantMsgEl, parsed.data);
          }
          if (parsed.type === 'chunk' && parsed.data) {
            removeSearchIndicator(assistantMsgEl);
            fullContent += parsed.data;
            updateAssistantContent(assistantMsgEl, fullContent);
          }
          if (parsed.type === 'assistant_message') {
            removeSearchIndicator(assistantMsgEl);
            updateAssistantContent(assistantMsgEl, parsed.data.content);
          }
          if (parsed.content) {
            fullContent += parsed.content;
            updateAssistantContent(assistantMsgEl, fullContent);
          }
          if (parsed.error) {
            showToast(parsed.error);
          }
        });
        if (fullContent) {
          guestMessages.push({ role: 'assistant', content: fullContent });
        }
        guestUsedCount++;
        updateGuestUI();
        if (guestUsedCount >= GUEST_LIMIT) {
          showLoginModal();
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        showToast('Terjadi kesalahan. Silakan coba lagi.');
        setAssistantError(assistantMsgEl);
      }
    } finally {
      isStreaming = false;
      abortController = null;
      btnStop.classList.add('hidden');
      btnSend.classList.remove('hidden');
      btnSend.disabled = !inputEl.value.trim() || (!user && guestUsedCount >= GUEST_LIMIT);
    }
  }

  function removeLastMessage() {
    const msgs = messagesEl.querySelectorAll('.message');
    if (msgs.length > 0) {
      msgs[msgs.length - 1].remove();
    }
  }

  async function readSSEStream(response, onEvent) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;

        const dataStr = trimmed.slice(5).trim();
        if (dataStr === '[DONE]') return;

        try {
          const parsed = JSON.parse(dataStr);
          onEvent(parsed);
        } catch {
          // skip malformed
        }
      }
    }
  }

  function appendMessage(role, content, isStreamingMsg = false) {
    const msg = document.createElement('div');
    msg.className = 'message';

    const avatarClass = role === 'user' ? 'user-avatar-msg' : 'assistant-avatar-msg';
    const avatarIcon = role === 'user'
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
      : '<img src="/img/logo.svg" alt="B" width="20" height="21" style="margin-top:1px">';

    const roleLabel = role === 'user' ? 'Kamu' : 'Bitcoder';

    const contentHTML = isStreamingMsg
      ? '<div class="typing-indicator"><span></span><span></span><span></span></div>'
      : renderMarkdown(content);

    msg.innerHTML = `
      <div class="message-inner">
        <div class="message-avatar ${avatarClass}">${avatarIcon}</div>
        <div class="message-body">
          <div class="message-role">${roleLabel}</div>
          <div class="message-content">${contentHTML}</div>
        </div>
      </div>
    `;

    messagesEl.appendChild(msg);
    processCodeBlocks(msg);
    scrollToBottom();
    return msg;
  }

  function updateAssistantContent(msgEl, content) {
    const contentEl = msgEl.querySelector('.message-content');
    const typingEl = contentEl.querySelector('.typing-indicator');
    if (typingEl) typingEl.remove();

    contentEl.dataset.raw = content;
    contentEl.innerHTML = renderMarkdown(content);
    processCodeBlocks(contentEl);
    scrollToBottom();
  }

  function setAssistantError(msgEl) {
    const contentEl = msgEl.querySelector('.message-content');
    contentEl.innerHTML = '<em style="color: var(--red-500);">Terjadi kesalahan.</em>';
  }

  function renderMarkdown(text) {
    if (!text) return '';

    let html = escapeHtml(text);

    html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const language = lang || 'code';
      const codeId = 'cb-' + Math.random().toString(36).slice(2, 9);
      return `<div class="code-block" data-code-id="${codeId}"><div class="code-block-header"><span class="code-block-lang">${language}</span><div class="code-block-actions"><button class="code-block-btn code-copy-btn" data-code-id="${codeId}" title="Copy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>Copy</button><button class="code-block-btn code-toggle-btn" data-code-id="${codeId}" title="Collapse"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>Minimize</button></div></div><div class="code-block-body" data-code-id="${codeId}"><pre><code class="language-${language}">${code.trim()}</code></pre></div></div>`;
    });

    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

    html = html.replace(/^\d+\.\s+(.+)$/gm, '<li>$1</li>');
    html = html.replace(/^[-*]\s+(.+)$/gm, '<li>$1</li>');

    html = html.replace(/\n{2,}/g, '</p><p>');
    html = html.replace(/\n/g, '<br>');
    html = '<p>' + html + '</p>';
    html = html.replace(/<p><\/p>/g, '');
    html = html.replace(/<p>(<div class="code-block")/g, '$1');
    html = html.replace(/(<\/div>)<\/p>/g, '$1');

    return html;
  }

  function showSearchIndicator(msgEl, text) {
    const contentEl = msgEl.querySelector('.message-content');
    const existing = contentEl.querySelector('.search-indicator');
    if (existing) return;

    const typing = contentEl.querySelector('.typing-indicator');
    if (typing) typing.remove();

    const indicator = document.createElement('div');
    indicator.className = 'search-indicator';
    indicator.innerHTML = '<div class="search-spinner"></div><span>' + escapeHtml(text || 'Searching the web...') + '</span>';
    contentEl.appendChild(indicator);
    scrollToBottom();
  }

  function removeSearchIndicator(msgEl) {
    const contentEl = msgEl.querySelector('.message-content');
    const indicator = contentEl.querySelector('.search-indicator');
    if (indicator) indicator.remove();
  }

  function processCodeBlocks(container) {
    container.querySelectorAll('.code-block').forEach((block) => {
      if (block.dataset.processed) return;
      block.dataset.processed = 'true';

      const codeId = block.dataset.codeId;
      const copyBtn = block.querySelector(`.code-copy-btn[data-code-id="${codeId}"]`);
      const toggleBtn = block.querySelector(`.code-toggle-btn[data-code-id="${codeId}"]`);
      const body = block.querySelector(`.code-block-body[data-code-id="${codeId}"]`);
      const codeEl = body.querySelector('code');

      if (copyBtn && codeEl) {
        copyBtn.addEventListener('click', () => {
          navigator.clipboard.writeText(codeEl.textContent).then(() => {
            copyBtn.classList.add('copied');
            copyBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>Copied!';
            setTimeout(() => {
              copyBtn.classList.remove('copied');
              copyBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>Copy';
            }, 2000);
          });
        });
      }

      if (toggleBtn && body) {
        let collapsed = false;
        toggleBtn.addEventListener('click', () => {
          collapsed = !collapsed;
          body.classList.toggle('collapsed', collapsed);
          toggleBtn.innerHTML = collapsed
            ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>Expand'
            : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>Minimize';
          toggleBtn.title = collapsed ? 'Expand' : 'Minimize';
        });
      }
    });
  }

  function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function stopStreaming() {
    if (abortController) {
      abortController.abort();
    }
    isStreaming = false;
    btnStop.classList.add('hidden');
    btnSend.classList.remove('hidden');
    btnSend.disabled = !inputEl.value.trim() || (!user && guestUsedCount >= GUEST_LIMIT);
  }

  async function loadSessions() {
    if (!user) return;

    try {
      const res = await fetch(`${API}/chat/sessions`, { credentials: 'include' });
      if (res.ok) {
        sessions = await res.json();
        renderHistory();
      }
    } catch {
      // silent
    }
  }

  function renderHistory() {
    if (!user) {
      chatHistory.innerHTML = '<div style="padding:16px;text-align:center;font-size:12px;color:var(--gray-400);">Login untuk menyimpan riwayat chat</div>';
      return;
    }

    if (sessions.length === 0) {
      chatHistory.innerHTML = '<div style="padding:16px;text-align:center;font-size:12px;color:var(--gray-400);">Belum ada riwayat chat</div>';
      return;
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today.getTime() - 86400000);
    const weekAgo = new Date(today.getTime() - 7 * 86400000);

    const groups = { today: [], yesterday: [], week: [], older: [] };

    for (const s of sessions) {
      const d = new Date(s.updatedAt);
      if (d >= today) groups.today.push(s);
      else if (d >= yesterday) groups.yesterday.push(s);
      else if (d >= weekAgo) groups.week.push(s);
      else groups.older.push(s);
    }

    let html = '';

    const renderGroup = (label, items) => {
      if (items.length === 0) return '';
      let h = `<div class="history-group-label">${label}</div>`;
      for (const s of items) {
        h += `
          <div class="history-item ${s.id === currentSessionId ? 'active' : ''}" data-id="${s.id}">
            <img src="/img/logo.svg" alt="" width="14" height="15" style="flex-shrink:0;opacity:0.5">
            <span class="history-item-text">${escapeHtml(s.title)}</span>
            <button class="history-item-delete" data-delete-id="${s.id}" title="Hapus">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        `;
      }
      return h;
    };

    html += renderGroup('Hari ini', groups.today);
    html += renderGroup('Kemarin', groups.yesterday);
    html += renderGroup('7 hari terakhir', groups.week);
    html += renderGroup('Lebih lama', groups.older);

    chatHistory.innerHTML = html;

    chatHistory.querySelectorAll('.history-item').forEach((item) => {
      item.addEventListener('click', (e) => {
        if (e.target.closest('.history-item-delete')) return;
        loadSession(item.dataset.id);
      });
    });

    chatHistory.querySelectorAll('.history-item-delete').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = btn.dataset.deleteId;
        try {
          await fetch(`${API}/chat/sessions/${id}`, {
            method: 'DELETE',
            credentials: 'include',
          });
          if (id === currentSessionId) {
            newChat();
          }
          await loadSessions();
        } catch {
          showToast('Gagal menghapus sesi');
        }
      });
    });
  }

  function highlightActiveSession() {
    chatHistory.querySelectorAll('.history-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.id === currentSessionId);
    });
  }

  async function loadSession(sessionId) {
    currentSessionId = sessionId;
    highlightActiveSession();
    closeSidebar();

    try {
      const res = await fetch(`${API}/chat/sessions/${sessionId}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed');
      const session = await res.json();

      messagesEl.innerHTML = '';
      hideWelcome();

      for (const msg of session.messages) {
        appendMessage(msg.role, msg.content);
      }
      scrollToBottom();
    } catch {
      showToast('Gagal memuat sesi');
    }
  }

  function showToast(message) {
    const existing = document.querySelector('.toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  window.addEventListener('beforeunload', () => {
    guestMessages = [];
    guestUsedCount = 0;
  });

  document.addEventListener('DOMContentLoaded', init);
})();
