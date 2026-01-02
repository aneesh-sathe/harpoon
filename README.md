# Cold Email Context Assistant

A Chrome extension that accumulates context from web pages and generates personalized cold emails using Ollama running locally on your machine.

## Features

- **Context Accumulation**: Press `Cmd+Shift+A` to capture page content with custom role labels
- **AI Generation**: Press `Cmd+Shift+G` to generate tailored cold emails using local Ollama
- **Quick Copy**: Press `Cmd+Shift+C` to copy generated email to clipboard
- **Side Panel GUI**: View and edit accumulated context in a non-intrusive side panel
- **Privacy First**: All processing happens locally on your machine

## Prerequisites

1. **Ollama** must be installed and running on your machine
   - Install from: https://ollama.ai
   - Pull the Gemma2 model: `ollama pull gemma2:2b`
   - Verify it's running: `ollama list`

2. **Chrome/Brave/Edge** browser (Chromium-based)

## Installation

1. **Download the extension files** to a folder on your computer with this structure:
   ```
   cold-email-assistant/
   ├── manifest.json
   ├── background.js
   ├── content.js
   ├── sidepanel.html
   ├── sidepanel.js
   ├── styles.css
   ├── config.json
   └── icons/
       ├── icon16.png
       ├── icon48.png
       └── icon128.png
   ```

2. **Create icon files** (or use placeholder images):
   - You need 16x16, 48x48, and 128x128 PNG icons
   - Place them in the `icons/` folder
   - Temporary: Use any PNG images and rename them

3. **Load the extension**:
   - Open Chrome/Brave and go to `chrome://extensions/`
   - Enable "Developer mode" (toggle in top-right)
   - Click "Load unpacked"
   - Select the `cold-email-assistant` folder
   - The extension should now appear in your extensions list

4. **Configure keyboard shortcuts** (optional):
   - Go to `chrome://extensions/shortcuts`
   - Find "Cold Email Context Assistant"
   - Customize the shortcuts if needed (default is Cmd+Shift+A/G/C)

## Configuration

Edit `config.json` to customize:

```json
{
  "ollama": {
    "endpoint": "http://localhost:11434",
    "model": "gemma2:2b"
  },
  "systemPrompt": "Your custom prompt here..."
}
```

### Changing the Model

To use a different Ollama model:
1. Pull the model: `ollama pull llama2` (or any other model)
2. Update `config.json`: `"model": "llama2"`
3. Reload the extension

### Custom System Prompt

Replace the `systemPrompt` value in `config.json` with your template. For example:

```json
{
  "systemPrompt": "You are an expert recruiter writing cold emails. Based on the context provided about the candidate, company, and role, write a personalized outreach email that: 1) Shows you've researched them, 2) Explains the opportunity clearly, 3) Has a specific call-to-action. Keep it under 150 words and professional."
}
```

## Usage Workflow

### 1. Accumulate Context

Browse web pages and press `Cmd+Shift+A` when you want to add content:

- **LinkedIn Profile** → Press `Cmd+Shift+A` → Enter role: "Person"
- **Company Website** → Press `Cmd+Shift+A` → Enter role: "Company"  
- **Job Posting** → Press `Cmd+Shift+A` → Enter role: "Job Role"

Each context is saved with separators: `---------- PERSON ----------`

### 2. Review & Edit (Optional)

- Click the extension icon to open the side panel
- View all accumulated context
- Manually edit if needed
- Click "💾 Save Edits" to persist changes

### 3. Generate Email

- Press `Cmd+Shift+G` anywhere
- Extension sends context to Ollama
- Generated email appears in side panel
- Notification confirms when ready

### 4. Copy & Use

- Press `Cmd+Shift+C` to copy email to clipboard
- Or click "📋 Copy" button in side panel
- Paste with `Cmd+V` into your email client

### 5. Start Fresh

- Click "🗑️ Clear Context" in side panel
- Ready to accumulate new context for next email

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Cmd+Shift+A` | Add current page content to context |
| `Cmd+Shift+G` | Generate cold email with accumulated context |
| `Cmd+Shift+C` | Copy generated email to clipboard |

*Shortcuts can be customized at `chrome://extensions/shortcuts`*

## Troubleshooting

### "Failed to generate email"
- **Check Ollama is running**: Open terminal and run `ollama list`
- **Verify model is installed**: Run `ollama pull gemma2:2b`
- **Test Ollama directly**: `curl http://localhost:11434/api/generate -d '{"model": "gemma2:2b", "prompt": "test"}'`

### "No context available"
- Add context first by pressing `Cmd+Shift+A` on a webpage
- Check side panel to verify context was captured

### Hotkeys not working
- Go to `chrome://extensions/shortcuts`
- Verify shortcuts are set correctly
- Make sure no other extension is using the same shortcuts
- On Mac, they should use `Command` not `Ctrl`

### Side panel not showing
- Click the extension icon in toolbar
- Or right-click and select "Open side panel"

## File Structure

```
cold-email-assistant/
├── manifest.json          # Extension configuration
├── background.js          # Service worker (handles hotkeys, API calls)
├── content.js            # Content script (minimal)
├── sidepanel.html        # Side panel UI
├── sidepanel.js          # Side panel logic
├── styles.css            # Styling
├── config.json           # User configuration (model, prompt, etc.)
└── icons/               # Extension icons
```

## Privacy & Data

- **All data stays local**: Context is stored in Chrome's local storage
- **No external services**: Ollama runs on your machine
- **No tracking**: No analytics or external connections
- **Temporary storage**: Context is cleared after each email generation

## Browser Compatibility

- ✅ Chrome (Manifest V3)
- ✅ Brave (Manifest V3)
- ✅ Edge (Manifest V3)
- ⚠️ Firefox (may need minor manifest adjustments)

## Advanced Usage

### Editing Context Manually

Open the side panel and edit the context textarea directly. The format is:

```
---------- PERSON ----------
Source: LinkedIn Profile
Added: 1/3/2026, 2:30 PM

John Doe is a software engineer...

---------- COMPANY ----------
Source: Company Website
Added: 1/3/2026, 2:35 PM

Acme Corp builds AI tools...
```

Click "💾 Save Edits" to persist your changes.

### Using Different Models

For better quality emails, try larger models:
- `ollama pull llama2:13b`
- `ollama pull mistral:7b`
- Update `config.json` accordingly

### Batch Processing

1. Accumulate multiple contexts (person, company, role, etc.)
2. Generate email
3. Copy and save to a document
4. Clear context
5. Repeat for next prospect

## Contributing

Feel free to modify and enhance the extension for your needs!

## License

MIT License - Free to use and modify

---

**Need Help?** Check Ollama docs at https://github.com/ollama/ollama