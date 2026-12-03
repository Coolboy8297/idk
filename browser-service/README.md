# VEYΛORA Remote Browser

This is a separate, experimental Chromium service. It does not replace or modify the existing VEYΛORA WebSocket/game service.

## Deploy on Render

1. In Render, choose **New + → Blueprint**.
2. Select the `Coolboy8297/idk` GitHub repository.
3. Set the Blueprint file path to `browser-service/render.yaml`.
4. Review the service and deploy it.
5. In the new service's Environment page, copy the generated `BROWSER_ACCESS_KEY` and keep it private. Do not put it in GitHub or share it publicly.
6. Open the service URL followed by `/health`. A healthy service returns JSON with `"ok": true`.

## Important limitations

- This is an experimental remote browser, not a VPN or an anonymity service.
- Render's free instance may run out of memory while Chromium is active, and free services can sleep. A failed launch on the free plan does not mean the code is broken.
- One browser session is supported at a time. Connecting a second user closes the first session.
- The service blocks obvious localhost/private-IP destinations as a basic safety measure. It is not intended to access private networks.
- Keep the access key private. Anyone with it can control the browser session.
- YouTube and other sites may still restrict playback, sign-in, DRM, or automated browsers.
