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
        model: 'gemma3:270m'
      },
      systemPrompt: 'You are an expert at writing personalized cold emails.'
    };
  }
}

// Initialize
loadConfig();

// Toggle panel when extension icon is clicked
chrome.action.onClicked.addListener(async (tab) => {
  console.log('Extension icon clicked on:', tab.url);
  
  // Check if page is accessible
  if (!isAccessiblePage(tab.url)) {
    console.log('Page is not accessible for content scripts');
    showNotification('Cannot open panel on this page (chrome://, edge://, or extension pages)', 'error');
    return;
  }
  
  console.log('Page is accessible, attempting to toggle panel...');
  
  try {
    // Try to send message to existing content script
    console.log('Trying to send message to existing content script...');
    await chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_PANEL' });
    console.log('Message sent successfully!');
  } catch (error) {
    console.log('Content script not loaded, injecting now...', error.message);
    // Content script not loaded, inject it first
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
      });
      console.log('Content script injected successfully');
      
      // Wait a bit for content script to initialize
      setTimeout(async () => {
        try {
          console.log('Sending toggle message after injection...');
          await chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_PANEL' });
          console.log('Toggle message sent!');
        } catch (e) {
          console.error('Failed to toggle panel after injection:', e);
        }
      }, 100);
    } catch (injectError) {
      console.error('Failed to inject content script:', injectError);
      showNotification('Cannot open panel on this page', 'error');
    }
  }
});

// Check if page is accessible for content scripts
function isAccessiblePage(url) {
  if (!url) return false;
  
  const restrictedProtocols = [
    'chrome://',
    'chrome-extension://',
    'edge://',
    'about:',
    'view-source:',
    'file://'
  ];
  
  return !restrictedProtocols.some(protocol => url.startsWith(protocol));
}

// Handle command shortcuts
chrome.commands.onCommand.addListener(async (command) => {
  console.log('Command received:', command);
  
  if (command === 'add-context') {
    await handleAddContext();
  } else if (command === 'generate-email') {
    await handleGenerateEmail();
  } else if (command === 'copy-email') {
    await handleCopyEmail();
  } else if (command === 'toggle-panel') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (!isAccessiblePage(tab.url)) {
      showNotification('Cannot open panel on this page', 'error');
      return;
    }
    
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_PANEL' });
    } catch (error) {
      // Content script not loaded, inject it first
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content.js']
        });
        
        setTimeout(async () => {
          try {
            await chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_PANEL' });
          } catch (e) {
            console.error('Failed to toggle panel:', e);
          }
        }, 100);
      } catch (injectError) {
        console.error('Failed to inject content script:', injectError);
        showNotification('Cannot open panel on this page', 'error');
      }
    }
  }
});

// Handle ADD CONTEXT
async function handleAddContext() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  // Check if page is accessible
  if (!isAccessiblePage(tab.url)) {
    showNotification('Cannot add context from this page', 'error');
    return;
  }
  
  // Show initial notification
  showNotification('Extracting page content...', 'info');
  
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
  // Show initial notification
  chrome.notifications.create('generate-start', {
    type: 'basic',
    iconUrl: 'icons/icon48.png',
    title: 'Cold Email Assistant',
    message: 'Generating email... Please wait.',
    priority: 2
  });
  
  // Update side panel with loading state
  broadcastMessage({ type: 'GENERATION_STARTED' });
  
  try {
    if (!config) await loadConfig();
    
    const storage = await chrome.storage.local.get(['contexts']);
    const contexts = storage.contexts || [];
    
    if (contexts.length === 0) {
      chrome.notifications.clear('generate-start');
      showNotification('No context available. Add context first.', 'error');
      broadcastMessage({ type: 'GENERATION_FAILED', error: 'No context available' });
      return;
    }
    
    // Build context string
    let contextString = '';
    contexts.forEach(ctx => {
      contextString += `\n---------- ${ctx.role.toUpperCase()} ----------\n`;
      contextString += ctx.content;
      contextString += '\n';
    });
    
    // Update progress
    broadcastMessage({ type: 'GENERATION_PROGRESS', progress: 30, message: 'Sending to Ollama...' });
    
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
    
    // Update progress
    broadcastMessage({ type: 'GENERATION_PROGRESS', progress: 70, message: 'Processing response...' });
    
    const data = await response.json();
    const generatedEmail = data.response;
    
    // Store generated email
    await chrome.storage.local.set({ 
      generatedEmail,
      generationTimestamp: new Date().toISOString()
    });
    
    // Clear loading notification
    chrome.notifications.clear('generate-start');
    showNotification('Email generated successfully!', 'success');
    
    // Update side panel
    broadcastMessage({ type: 'EMAIL_GENERATED', email: generatedEmail, progress: 100 });
    
  } catch (error) {
    console.error('Error generating email:', error);
    chrome.notifications.clear('generate-start');
    showNotification(`Failed to generate: ${error.message}`, 'error');
    broadcastMessage({ type: 'GENERATION_FAILED', error: error.message });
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
  const noscripts = clone.getElementsByTagName('noscript');
  
  // Remove unwanted elements
  while(scripts.length > 0) scripts[0].remove();
  while(styles.length > 0) styles[0].remove();
  while(noscripts.length > 0) noscripts[0].remove();
  
  // Get text and limit to first 10,000 characters to avoid slowness
  let text = (clone.innerText || clone.textContent || '').trim();
  
  // Limit length to avoid performance issues
  if (text.length > 10000) {
    text = text.substring(0, 10000) + '\n\n[Content truncated for performance]';
  }
  
  return text;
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