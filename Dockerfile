# Use official Microsoft Playwright image with Ubuntu Jammy & pre-installed browser dependencies
ARG PLAYWRIGHT_VERSION=v1.49.1-jammy
FROM mcr.microsoft.com/playwright:${PLAYWRIGHT_VERSION}

# Set environment (headed mode inside Xvfb for authentic visibility/focus telemetry)
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    HEADLESS=false \
    BROWSER_CHANNEL=chrome \
    AUTH_STATE_PATH=/app/auth_state.json

WORKDIR /app

# Install Xvfb and original Google Chrome Stable (valid TLS/JA3/JA4 fingerprints)
RUN apt-get update && apt-get install -y --no-install-recommends \
    xvfb \
    wget \
    gnupg \
    ca-certificates \
    && mkdir -p /etc/apt/keyrings \
    && wget -q -O - https://dl.google.com/linux/linux_signing_key.pub | gpg --dearmor -o /etc/apt/keyrings/google-chrome.gpg \
    && echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/google-chrome.gpg] http://dl.google.com/linux/chrome/deb/ stable main" > /etc/apt/sources.list.d/google-chrome.list \
    && apt-get update && apt-get install -y --no-install-recommends google-chrome-stable \
    && rm -rf /var/lib/apt/lists/*

# Copy package manifests first for efficient Docker layer caching
COPY package*.json ./

# Install production dependencies only (patchright uses installed google-chrome-stable)
RUN npm ci --omit=dev

# Copy application source code
COPY src ./src
COPY generate_auth.js ./

# Expose API port
EXPOSE 3000

# Run as non-root user (playwright base image provides 'pwuser')
USER pwuser

# Healthcheck using native Node.js fetch with configured API_KEY
HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
  CMD node -e 'fetch("http://127.0.0.1:3000/health", { headers: { Authorization: "Bearer " + (process.env.API_KEY || "") } }).then(r => r.ok ? process.exit(0) : process.exit(1)).catch(() => process.exit(1))'

# Start API server inside Xvfb virtual display with headed Chrome
CMD ["xvfb-run", "--auto-servernum", "--server-args=-screen 0 1280x800x24", "node", "src/server.js"]
