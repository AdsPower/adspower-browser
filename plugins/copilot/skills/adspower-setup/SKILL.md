---
name: adspower-setup
description: Check AdsPower Local API connectivity and troubleshoot local API key or RPA Plus port configuration in GitHub Copilot CLI.
---

1. Verify that AdsPower is running and Local API is enabled. For RPA, verify RPA Plus separately.
2. If tools are missing, check the plugin registration and npx availability. For authentication failures, ask the user to set API_KEY privately in a dedicated local shell and restart Copilot from that shell. Use a hidden input prompt so the key is not recorded in shell history. Never inspect, print or request secrets in chat.
3. Compare the configured ports with the desktop settings. Defaults are 50325 for Local API and 20409 for RPA Plus.
4. Use a read-only status tool if available. Report each service independently. Do not open profiles or execute tasks as a connectivity test.
