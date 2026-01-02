// Panel JavaScript (runs inside iframe)
let currentContexts = [];

// DOM elements
const contextEditor = document.getElementById('contextEditor');
const emailOutput = document.getElementById('emailOutput');
const contextCount = document.getElementById('contextCount');
const generateBtn = document.getElementById('generateBtn');
const clearBtn = document.getElementById('clearBtn');
const saveContextBtn = document.getElementById('saveContextBtn');
const copyEmailBtn = document.getElementById('copyEmailBtn');
const statusEl = document.getElementById('status');
const loadingBar = document.getElementById('loadingBar');
const loadingProgress = document.getElementById('loadingProgress');
const loadingMessage = document.getElementById('loadingMessage');
const shortcutsList = document.getElementById('shortcutsList');
const closeBtn = document.getElementById('closeBtn');

// Initialize
async function init() {
  await loadData();
  await loadShortcuts();
  setupEventListeners();
}

// Close button handler
closeBtn.addEventListener('click', () => {
  window.parent.postMessage({ type: 'CEA_CLOSE_PANEL' }, '*');
});

// Load keyboard shortcuts from manifest
async function loadShortcuts() {
  try {
    const commands = await chrome.commands.getAll();
    
    if (commands && commands.length > 0) {
      shortcutsList.innerHTML = '';
      
      const commandLabels = {
        'add-context': 'Add Context',
        'generate-email': 'Generate Email',
        'copy-email': 'Copy Email',
        'toggle-panel': 'Toggle Panel'
      };
      
      commands.forEach(command => {
        if (command.shortcut) {
          const shortcutItem = document.createElement('div');
          shortcutItem.className = 'shortcut-item';
          
          // Parse shortcut (e.g., "Command+Shift+A")
          const keys = command.shortcut.split('+');
          const keysHTML = keys.map(key => `<kbd>${key}</kbd>`).join(' + ');
          
          shortcutItem.innerHTML = `
            ${keysHTML}
            <span>${commandLabels[command.name] || command.description}</span>
          `;
          
          shortcutsList.appendChild(shortcutItem);
        }
      });
      
      // If no shortcuts configured
      if (shortcutsList.children.length === 0) {
        shortcutsList.innerHTML = '<div class="shortcut-loading">No shortcuts configured. Visit chrome://extensions/shortcuts to set them up.</div>';
      }
    }
  } catch (error) {
    if (error.message && error.message.includes('Extension context invalidated')) {
      console.log('Extension was reloaded. Please close and reopen the panel.');
      return;
    }
    console.error('Error loading shortcuts:', error);
    shortcutsList.innerHTML = '<div class="shortcut-loading">Unable to load shortcuts</div>';
  }
}

// Load contexts and generated email
async function loadData() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_CONTEXTS' });
    
    if (response) {
      currentContexts = response.contexts || [];
      displayContexts();
      
      if (response.generatedEmail) {
        displayEmail(response.generatedEmail);
      }
    }
  } catch (error) {
    // Extension context invalidated - happens when extension reloads
    if (error.message && error.message.includes('Extension context invalidated')) {
      console.log('Extension was reloaded. Please close and reopen the panel.');
      return;
    }
    console.error('Error loading data:', error);
    setStatus('Error loading data', 'error');
  }
}

// Display contexts in editor
function displayContexts() {
  if (currentContexts.length === 0) {
    contextEditor.value = '';
    contextCount.textContent = '0 items';
    return;
  }
  
  let contextString = '';
  currentContexts.forEach((ctx, index) => {
    if (index > 0) contextString += '\n';
    contextString += `---------- ${ctx.role.toUpperCase()} ----------\n`;
    contextString += `Source: ${ctx.title || ctx.url}\n`;
    contextString += `Added: ${new Date(ctx.timestamp).toLocaleString()}\n\n`;
    contextString += ctx.content;
    contextString += '\n';
  });
  
  contextEditor.value = contextString;
  contextCount.textContent = `${currentContexts.length} item${currentContexts.length !== 1 ? 's' : ''}`;
}

// Display generated email
function displayEmail(email) {
  if (!email) {
    emailOutput.innerHTML = '<p class="placeholder">No email generated yet.</p>';
    copyEmailBtn.style.display = 'none';
    return;
  }
  
  // Format email with line breaks
  const formattedEmail = email.replace(/\n/g, '<br>');
  emailOutput.innerHTML = `<div class="email-content">${formattedEmail}</div>`;
  copyEmailBtn.style.display = 'inline-block';
}

// Setup event listeners
function setupEventListeners() {
  generateBtn.addEventListener('click', async () => {
    showLoading(0, 'Initializing...');
    generateBtn.disabled = true;
    
    try {
      await chrome.runtime.sendMessage({ type: 'TRIGGER_GENERATE' });
      // Progress will be updated via message listener
    } catch (error) {
      console.error('Generate error:', error);
      hideLoading();
      setStatus('Failed to generate email', 'error');
    } finally {
      generateBtn.disabled = false;
    }
  });
  
  clearBtn.addEventListener('click', async () => {
    if (!confirm('Clear all context? This cannot be undone.')) {
      return;
    }
    
    try {
      await chrome.runtime.sendMessage({ type: 'CLEAR_CONTEXTS' });
      currentContexts = [];
      displayContexts();
      emailOutput.innerHTML = '<p class="placeholder">Context cleared.</p>';
      copyEmailBtn.style.display = 'none';
      setStatus('Context cleared', 'success');
    } catch (error) {
      if (error.message && error.message.includes('Extension context invalidated')) {
        console.log('Extension was reloaded. Please close and reopen the panel.');
        return;
      }
      console.error('Clear error:', error);
      setStatus('Failed to clear context', 'error');
    }
  });
  
  saveContextBtn.addEventListener('click', async () => {
    // Parse edited context back into structured format
    const editedText = contextEditor.value;
    
    // Simple parsing: split by separator lines
    const sections = editedText.split(/----------.*?----------/);
    
    if (sections.length > 1) {
      // User has edited, we'll update the main content of each context
      const updatedContexts = currentContexts.map((ctx, index) => {
        if (sections[index + 1]) {
          return {
            ...ctx,
            content: sections[index + 1].trim()
          };
        }
        return ctx;
      });
      
      try {
        await chrome.runtime.sendMessage({ 
          type: 'UPDATE_CONTEXTS', 
          contexts: updatedContexts 
        });
        currentContexts = updatedContexts;
        setStatus('Context saved', 'success');
      } catch (error) {
        console.error('Save error:', error);
        setStatus('Failed to save context', 'error');
      }
    } else {
      setStatus('No changes to save', 'info');
    }
  });
  
  copyEmailBtn.addEventListener('click', async () => {
    const emailText = emailOutput.textContent;
    try {
      await navigator.clipboard.writeText(emailText);
      setStatus('Email copied to clipboard!', 'success');
      
      // Visual feedback
      copyEmailBtn.textContent = '✓ Copied';
      setTimeout(() => {
        copyEmailBtn.textContent = '📋 Copy';
      }, 2000);
    } catch (error) {
      console.error('Copy error:', error);
      setStatus('Failed to copy email', 'error');
    }
  });
}

// Listen for updates from background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'CONTEXT_UPDATED') {
    loadData();
    setStatus('Context updated', 'success');
  }
  
  if (message.type === 'GENERATION_STARTED') {
    showLoading(10, 'Preparing context...');
  }
  
  if (message.type === 'GENERATION_PROGRESS') {
    showLoading(message.progress, message.message);
  }
  
  if (message.type === 'EMAIL_GENERATED') {
    hideLoading();
    displayEmail(message.email);
    setStatus('Email generated successfully!', 'success');
  }
  
  if (message.type === 'GENERATION_FAILED') {
    hideLoading();
    setStatus(`Generation failed: ${message.error}`, 'error');
  }
});

// Show loading bar
function showLoading(progress, message) {
  loadingBar.style.display = 'block';
  emailOutput.style.display = 'none';
  loadingProgress.style.width = `${progress}%`;
  loadingMessage.textContent = message;
}

// Hide loading bar
function hideLoading() {
  loadingBar.style.display = 'none';
  emailOutput.style.display = 'block';
}

// Set status message
function setStatus(message, type = 'info') {
  statusEl.textContent = message;
  statusEl.className = `status status-${type}`;
  
  // Auto-clear after 3 seconds
  setTimeout(() => {
    statusEl.textContent = 'Ready';
    statusEl.className = 'status';
  }, 3000);
}

// Initialize on load
init();