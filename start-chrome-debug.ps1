# Launches Chrome with remote debugging enabled on port 9222 so Gemini Video Studio
# can reuse your logged-in Google Flow session.
# Note: Close existing Chrome windows first if port 9222 does not bind.
Start-Process "C:\Program Files\Google\Chrome\Application\chrome.exe" -ArgumentList "--remote-debugging-port=9222", "https://labs.google/fx/tools/flow"
