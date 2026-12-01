const $ = id => document.getElementById(id);
let pendingPlanId = null;

async function api(url, options = {}) {
  const headers = new Headers(options.headers || {});

  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'same-origin'
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function status(message) {
  if ($('featureStatus')) $('featureStatus').textContent = message;
}

function fillList(id, rows, textForRow) {
  const target = $(id);
  if (!target) return;

  target.replaceChildren();
  if (!rows || !rows.length) {
    const item = document.createElement('li');
    item.textContent = 'Nothing to show yet.';
    target.appendChild(item);
    return;
  }

  for (const row of rows) {
    const item = document.createElement('li');
    item.textContent = textForRow(row);
    target.appendChild(item);
  }
}

function asArray(data, key) {
  if (Array.isArray(data)) return data;
  return data?.[key] || data?.items || [];
}

/* Knowledge Vault */

async function loadKnowledge() {
  const query = encodeURIComponent($('knowledgeQuery')?.value || '');
  const data = await api(`/api/knowledge?q=${query}`);
  const list = $('knowledgeResults');
  list.replaceChildren();

  for (const document of data.documents || []) {
    const item = document.createElement('li');
    item.textContent = `${document.title} — ${document.preview || ''} `;

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Delete';
    remove.addEventListener('click', async () => {
      await api(`/api/knowledge/${document.id}`, { method: 'DELETE' });
      await loadKnowledge();
    });

    item.appendChild(remove);
    list.appendChild(item);
  }
}

$('knowledgeUploadForm')?.addEventListener('submit', async event => {
  event.preventDefault();

  try {
    const file = $('knowledgeFile').files[0];
    if (!file) return;

    const body = new FormData();
    body.append('file', file);

    const result = await api('/api/knowledge/upload', {
      method: 'POST',
      body
    });

    status(`Added ${result.title}. Extracted ${result.charactersExtracted} characters.`);
    $('knowledgeFile').value = '';
    await loadKnowledge();
  } catch (error) {
    status(error.message);
  }
});

$('knowledgeSearchForm')?.addEventListener('submit', async event => {
  event.preventDefault();
  try {
    await loadKnowledge();
  } catch (error) {
    status(error.message);
  }
});

$('knowledgeAskForm')?.addEventListener('submit', async event => {
  event.preventDefault();

  try {
    const data = await api('/api/knowledge/ask', {
      method: 'POST',
      body: JSON.stringify({ question: $('knowledgeQuestion').value })
    });

    $('knowledgeAnswer').textContent = data.answer;
  } catch (error) {
    $('knowledgeAnswer').textContent = error.message;
  }
});

/* Mission planner */

$('plannerForm')?.addEventListener('submit', async event => {
  event.preventDefault();

  try {
    const data = await api('/api/planner/preview', {
      method: 'POST',
      body: JSON.stringify({ goal: $('plannerGoal').value })
    });

    pendingPlanId = data.planId;
    fillList('planPreview', data.tasks, task => task.title);
    $('commitPlanBtn').hidden = false;
  } catch (error) {
    status(error.message);
  }
});

$('commitPlanBtn')?.addEventListener('click', async () => {
  if (!pendingPlanId) return;

  try {
    const result = await api('/api/planner/commit', {
      method: 'POST',
      body: JSON.stringify({ planId: pendingPlanId, confirm: true })
    });

    pendingPlanId = null;
    $('commitPlanBtn').hidden = true;
    status(`Created ${result.missions.length} missions.`);
  } catch (error) {
    status(error.message);
  }
});

/* Approved actions */

$('actionForm')?.addEventListener('submit', async event => {
  event.preventDefault();

  try {
    const preview = await api('/api/actions/preview', {
      method: 'POST',
      body: JSON.stringify({
        type: 'open_app',
        app: $('approvedApp').value
      })
    });

    // The second request is only made after the user approves the preview.
    if (!window.confirm(`${preview.description}\n\nDo you want to proceed?`)) return;

    await api('/api/actions/confirm', {
      method: 'POST',
      body: JSON.stringify({ actionId: preview.actionId, confirm: true })
    });

    $('actionStatus').textContent = 'Approved action completed.';
  } catch (error) {
    $('actionStatus').textContent = error.message;
  }
});

/* Reminders */

async function loadReminders() {
  const data = await api('/api/reminders');
  const list = $('reminderList');
  list.replaceChildren();

  for (const reminder of data.reminders || []) {
    const item = document.createElement('li');
    item.textContent = `${reminder.title} — ${new Date(reminder.due_at).toLocaleString()} `;

    const complete = document.createElement('button');
    complete.type = 'button';
    complete.textContent = 'Complete';
    complete.addEventListener('click', async () => {
      await api(`/api/reminders/${reminder.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: true })
      });
      await loadReminders();
    });

    item.appendChild(complete);
    list.appendChild(item);

    if (
      'Notification' in window &&
      Notification.permission === 'granted' &&
      new Date(reminder.due_at).getTime() <= Date.now()
    ) {
      const key = `phantom-reminder-${reminder.id}-${reminder.due_at}`;
      if (!sessionStorage.getItem(key)) {
        new Notification('PHANTOM reminder', { body: reminder.title });
        sessionStorage.setItem(key, 'shown');
      }
    }
  }

  if (!list.children.length) {
    const item = document.createElement('li');
    item.textContent = 'No active reminders.';
    list.appendChild(item);
  }
}

$('reminderForm')?.addEventListener('submit', async event => {
  event.preventDefault();

  try {
    const dueAt = new Date($('reminderAt').value);
    await api('/api/reminders', {
      method: 'POST',
      body: JSON.stringify({
        title: $('reminderTitle').value,
        dueAt: dueAt.toISOString()
      })
    });

    $('reminderForm').reset();
    await loadReminders();
    status('Reminder saved.');
  } catch (error) {
    status(error.message);
  }
});

$('enableNotificationsBtn')?.addEventListener('click', async () => {
  if ('Notification' in window) {
    await Notification.requestPermission();
    status(`Notification permission: ${Notification.permission}`);
  }
});

/* Briefing and insights */

async function loadBriefing() {
  const data = await api('/api/briefing');
  const rows = [
    ...(data.reminders || []).map(item =>
      `Reminder: ${item.title} — ${new Date(item.due_at).toLocaleString()}`
    ),
    ...(data.missions || []).map(item =>
      `Mission: ${item.title} (${item.progress || 0}%)`
    ),
    ...(data.recentNotes || []).map(item => `Recent note: ${item.title}`),
    ...(data.insights || []).map(item => `Insight: ${item.message}`)
  ];

  fillList('briefingList', rows, value => value);
}

async function loadInsights() {
  const data = await api('/api/insights');
  fillList('insightList', data.insights, item => item.message);
}

$('refreshBriefingBtn')?.addEventListener('click', () => loadBriefing().catch(e => status(e.message)));
$('refreshInsightsBtn')?.addEventListener('click', () => loadInsights().catch(e => status(e.message)));

/* Memory controls */

async function loadMemory() {
  const data = await api('/api/memory');
  const memoryItems = asArray(data, 'memory');
  const list = $('memoryList');
  list.replaceChildren();

  for (const memory of memoryItems) {
    const item = document.createElement('li');
    item.textContent = `[${memory.key_type}] ${memory.content} `;

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Edit';
    edit.addEventListener('click', async () => {
      const content = window.prompt('Edit memory:', memory.content);
      if (content === null || !content.trim()) return;

      await api(`/api/memory/${memory.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ content })
      });
      await loadMemory();
    });

    const pin = document.createElement('button');
    pin.type = 'button';
    pin.textContent = memory.pinned ? 'Unpin' : 'Pin';
    pin.addEventListener('click', async () => {
      await api(`/api/memory/${memory.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ pinned: !memory.pinned })
      });
      await loadMemory();
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Delete';
    remove.addEventListener('click', async () => {
      await api(`/api/memory/${memory.id}`, { method: 'DELETE' });
      await loadMemory();
    });

    item.append(edit, pin, remove);
    list.appendChild(item);
  }
}

$('refreshMemoryBtn')?.addEventListener('click', () => loadMemory().catch(e => status(e.message)));

/* GitHub */

$('loadGithubBtn')?.addEventListener('click', async () => {
  try {
    const data = await api('/api/integrations/github');
    const rows = [
      `${data.name}: ${data.description || 'No description'}`,
      `Stars: ${data.stars}; open issues: ${data.openIssues}`,
      ...(data.issues || []).map(issue => `#${issue.number}: ${issue.title} — ${issue.url}`)
    ];

    fillList('githubList', rows, value => value);
  } catch (error) {
    fillList('githubList', [error.message], value => value);
  }
});

/* Persistent conversations */

async function loadChatHistory(conversationId) {
  const chat = $('chatMessages');
  if (!chat) return;

  const data = await api(`/api/conversations/${encodeURIComponent(conversationId)}/messages`);
  chat.replaceChildren();

  for (const message of data.messages || []) {
    const bubble = document.createElement('div');
    bubble.className = `feature-chat-message ${message.role === 'user' ? 'user' : 'assistant'}`;
    bubble.textContent = message.content;
    chat.appendChild(bubble);
  }

  chat.scrollTop = chat.scrollHeight;
}

async function loadConversations() {
  const select = $('conversationSelect');
  if (!select) return;

  let data = await api('/api/conversations');
  let conversations = data.conversations || [];

  if (!conversations.length) {
    const created = await api('/api/conversations', {
      method: 'POST',
      body: JSON.stringify({ title: 'General' })
    });
    conversations = [created.conversation];
  }

  select.replaceChildren();

  for (const conversation of conversations) {
    const option = document.createElement('option');
    option.value = conversation.id;
    option.textContent = conversation.title;
    select.appendChild(option);
  }

  const savedId = localStorage.getItem('phantomConversationId');
  select.value = conversations.some(item => item.id === savedId)
    ? savedId
    : conversations[0].id;

  window.phantomConversationId = select.value;
  localStorage.setItem('phantomConversationId', select.value);
  await loadChatHistory(select.value);
}

$('conversationSelect')?.addEventListener('change', async event => {
  window.phantomConversationId = event.target.value;
  localStorage.setItem('phantomConversationId', event.target.value);
  await loadChatHistory(event.target.value);
});

$('newConversationBtn')?.addEventListener('click', async () => {
  const created = await api('/api/conversations', {
    method: 'POST',
    body: JSON.stringify({ title: 'New conversation' })
  });
  await loadConversations();
  $('conversationSelect').value = created.conversation.id;
  $('conversationSelect').dispatchEvent(new Event('change'));
});

/* Logout */

$('logoutLink')?.addEventListener('click', async event => {
  event.preventDefault();
  await api('/api/auth/logout', { method: 'POST' });
  window.location.href = '/pages/login.html';
});

document.addEventListener('DOMContentLoaded', async () => {
  for (const task of [
    loadKnowledge,
    loadReminders,
    loadBriefing,
    loadInsights,
    loadMemory,
    loadConversations
  ]) {
    try {
      await task();
    } catch (error) {
      console.warn(error);
    }
  }

  // Browser notifications only work while this dashboard page is open.
  setInterval(() => loadReminders().catch(console.warn), 60 * 1000);
});
