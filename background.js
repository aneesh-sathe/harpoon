// Background service worker
let config = null;

// Load configuration
async function loadConfig() {
  try {
    const response = await fetch(chrome.runtime.getURL('config.json'));
    config = await response.json();
    console.log('Config loaded:', config);
  } catch (error) {
    console.error('Failed to load config:', error);
    config = {
      ollama: {
        endpoint: 'http://localhost:11434',
        model: 'gemma2:2b'
      },
      systemPrompt: 'You are an expert at writing personalized cold emails.'
    };
  }
}

// Initialize
loadConfig();

// Handle extension icon click - open side panel
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.sidePanel.open({ windowId: tab.windowId });
  } catch (error) {
    console.error('Error opening side panel:', error);
  }
});

// Handle command shortcuts
chrome.commands.onCommand.addListener(async (command) => {
  console.log('Command received:', command);
  
  // Show notification to confirm hotkey is detected
  showNotification(`Hotkey detected: ${command}`, 'info');
  
  if (command === 'add-context') {
    await handleAddContext();
  } else if (command === 'generate-email') {
    await handleGenerateEmail();
  } else if (command === 'copy-email') {
    await handleCopyEmail();
  }
});

// Handle ADD CONTEXT
async function handleAddContext() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  // Inject content script if needed and get page content
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageContent
    });
    
    const pageContent = result.result;
    
    if (!pageContent || pageContent.trim() === '') {
      showNotification('No content found on page', 'error');
      return;
    }
    
    // Prompt for context role
    const [roleResult] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: promptForContextRole
    });
    
    const contextRole = roleResult.result;
    
    if (!contextRole) {
      showNotification('Context addition cancelled', 'info');
      return;
    }
    
    // Store context
    const storage = await chrome.storage.local.get(['contexts']);
    const contexts = storage.contexts || [];
    
    contexts.push({
      role: contextRole,
      content: pageContent,
      url: tab.url,
      title: tab.title,
      timestamp: new Date().toISOString()
    });
    
    await chrome.storage.local.set({ contexts });
    
    showNotification(`Added context: ${contextRole}`, 'success');
    
    // Update side panel if open
    broadcastMessage({ type: 'CONTEXT_UPDATED' });
    
  } catch (error) {
    console.error('Error adding context:', error);
    showNotification('Failed to add context', 'error');
  }
}

// Handle GENERATE EMAIL
async function handleGenerateEmail() {
  showNotification('Generating email...', 'info');
  
  try {
    if (!config) await loadConfig();
    
    const storage = await chrome.storage.local.get(['contexts']);
    const contexts = storage.contexts || [];
    
    if (contexts.length === 0) {
      showNotification('No context available. Add context first.', 'error');
      return;
    }
    
    // Build context string
    let contextString = '';
    contexts.forEach(ctx => {
      contextString += `\n---------- ${ctx.role.toUpperCase()} ----------\n`;
      contextString += ctx.content;
      contextString += '\n';
    });
    
    // Call Ollama API
    const response = await fetch(`${config.ollama.endpoint}/api/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: config.ollama.model,
        prompt: `${config.systemPrompt}\n\nContext:\n${contextString}\n\nGenerate a cold email based on the above context:`,
        stream: false
      })
    });
    
    if (!response.ok) {
      throw new Error(`Ollama API error: ${response.status}`);
    }
    
    const data = await response.json();
    const generatedEmail = data.response;
    
    // Store generated email
    await chrome.storage.local.set({ 
      generatedEmail,
      generationTimestamp: new Date().toISOString()
    });
    
    showNotification('Email generated successfully!', 'success');
    
    // Update side panel
    broadcastMessage({ type: 'EMAIL_GENERATED', email: generatedEmail });
    
  } catch (error) {
    console.error('Error generating email:', error);
    showNotification(`Failed to generate: ${error.message}`, 'error');
  }
}

// Handle COPY EMAIL
async function handleCopyEmail() {
  try {
    const storage = await chrome.storage.local.get(['generatedEmail']);
    
    if (!storage.generatedEmail) {
      showNotification('No email to copy. Generate one first.', 'error');
      return;
    }
    
    // Copy to clipboard using offscreen document for service worker
    await copyToClipboard(storage.generatedEmail);
    
    showNotification('Email copied to clipboard!', 'success');
    
  } catch (error) {
    console.error('Error copying email:', error);
    showNotification('Failed to copy email', 'error');
  }
}

// Helper: Extract page content (runs in page context)
function extractPageContent() {
  // Get all visible text content
  const body = document.body;
  if (!body) return '';
  
  // Remove script and style elements
  const clone = body.cloneNode(true);
  const scripts = clone.getElementsByTagName('script');
  const styles = clone.getElementsByTagName('style');
  
  while(scripts.length > 0) scripts[0].remove();
  while(styles.length > 0) styles[0].remove();
  
  return clone.innerText || clone.textContent || '';
}

// Helper: Prompt for context role (runs in page context)
function promptForContextRole() {
  const role = prompt('Enter context role (e.g., Person, Company, Job Role):');
  return role ? role.trim() : null;
}

// Helper: Show notification
function showNotification(message, type = 'info') {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon48.png',
    title: 'Cold Email Assistant',
    message: message,
    priority: 2
  });
}

// Helper: Copy to clipboard
async function copyToClipboard(text) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (textToCopy) => {
      navigator.clipboard.writeText(textToCopy);
    },
    args: [text]
  });
}

// Helper: Broadcast message to side panel
function broadcastMessage(message) {
  chrome.runtime.sendMessage(message).catch(() => {
    // Side panel might not be open, ignore error
  });
}

// Handle messages from side panel
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_CONTEXTS') {
    chrome.storage.local.get(['contexts', 'generatedEmail']).then(sendResponse);
    return true;
  }
  
  if (message.type === 'CLEAR_CONTEXTS') {
    chrome.storage.local.remove(['contexts', 'generatedEmail']).then(() => {
      showNotification('Context cleared', 'success');
      sendResponse({ success: true });
    });
    return true;
  }
  
  if (message.type === 'UPDATE_CONTEXTS') {
    chrome.storage.local.set({ contexts: message.contexts }).then(() => {
      sendResponse({ success: true });
    });
    return true;
  }
  
  if (message.type === 'TRIGGER_GENERATE') {
    handleGenerateEmail().then(() => sendResponse({ success: true }));
    return true;
  }
});