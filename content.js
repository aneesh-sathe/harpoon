// Content script - handles panel injection and display
console.log('🟢 Cold Email Assistant content script loaded');

let panelInjected = false;
let panelVisible = false;

// Prevent multiple injections on the same page
if (window.ceaInjected) {
  console.log('⚠️ CEA already injected on this page');
} else {
  window.ceaInjected = true;
  console.log('✅ CEA initializing...');
  
  // Listen for messages from background
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('📨 Message received in content script:', message);
    
    if (message.type === 'TOGGLE_PANEL') {
      console.log('🔄 Toggling panel...');
      togglePanel();
      sendResponse({ success: true });
    }
    return true; // Keep message channel open
  });
  
  console.log('✅ CEA message listener registered');
}

// Toggle panel visibility
function togglePanel() {
  console.log('togglePanel called. panelInjected:', panelInjected, 'panelVisible:', panelVisible);
  
  if (!panelInjected) {
    console.log('Panel not injected yet, injecting now...');
    injectPanel();
  } else {
    const panel = document.getElementById('cea-side-panel');
    console.log('Panel element found:', !!panel);
    
    if (panel) {
      panelVisible = !panelVisible;
      console.log('Setting panel visibility to:', panelVisible);
      
      if (panelVisible) {
        panel.classList.add('cea-visible');
      } else {
        panel.classList.remove('cea-visible');
      }
    }
  }
}

// Inject panel into page
function injectPanel() {
  console.log('injectPanel called');
  
  // Check if already exists
  if (document.getElementById('cea-side-panel')) {
    console.log('Panel already exists in DOM, just showing it');
    const panel = document.getElementById('cea-side-panel');
    panel.classList.add('cea-visible');
    panelVisible = true;
    panelInjected = true;
    return;
  }
  
  console.log('Creating new panel iframe...');
  
  // Create iframe for isolated panel
  const iframe = document.createElement('iframe');
  iframe.id = 'cea-side-panel';
  iframe.className = 'cea-panel-iframe';
  iframe.src = chrome.runtime.getURL('panel.html');
  
  console.log('Panel iframe src:', iframe.src);
  
  document.body.appendChild(iframe);
  console.log('Panel iframe appended to body');
  
  panelInjected = true;
  panelVisible = true;
  
  // Add visible class after a short delay for animation
  setTimeout(() => {
    console.log('Adding visible class to panel');
    iframe.classList.add('cea-visible');
  }, 10);
  
  // Listen for close button clicks from iframe
  window.addEventListener('message', (event) => {
    if (event.data.type === 'CEA_CLOSE_PANEL') {
      console.log('Close panel message received');
      togglePanel();
    }
  });
  
  console.log('✅ Panel injection complete');
}