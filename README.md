# RuvviChat Lite v0.2 (Windows source project)

Native C++17 console application and a loopback-only OBS browser overlay. This is a replacement, not a patch for the old gRPC version. No CMake, vcpkg, gRPC or Protobuf. The two header-only libraries are downloaded by build.bat: cpp-httplib v0.18.7 (MIT) and nlohmann/json v3.12.0 (MIT). No library compilation or package manager is needed. WinHTTP provides TLS and the Twitch WebSocket client. The supplied Christmas CSS and SVG are copied unchanged from the previous source project.

## Build and test first
1. Extract all files directly into `%USERPROFILE%\Downloads\RuvviChatLite` (the ZIP has no enclosing directory). Do not overwrite your old project.
2. Open the x64 Native Tools Command Prompt for Visual Studio 2026. Run `cd /d "%USERPROFILE%\Downloads\RuvviChatLite"`, then `build.bat`. You need an internet connection for the two headers on the first build. If downloading fails, retry; completed headers are reused. No administrator access should be needed in Downloads. The resulting executable is `RuvviChatLite.exe` next to the `web` directory.
3. Run `start.bat`. With empty config, both platform connections are intentionally disabled.
4. Open `http://127.0.0.1:8787/` in Chrome. Click Send two test messages. The iframe shows the combined overlay. Do not use localhost in place of 127.0.0.1: the server checks the Host header for security.
5. In OBS add a Browser Source, URL `http://127.0.0.1:8787/chat`, width 400, height 800, 30 FPS. Use default transparent browser-source CSS. The theme lives in `web/style.css` and `web/snow.svg`.

## Live connections (after local test passes)
Close the app before editing `config.json`. Do not share this file. Empty settings disable the relevant platform.
- YouTube: create a Google Cloud project at https://console.cloud.google.com/; enable YouTube Data API v3 and create an API key restricted to that API. Put it in `youtube_api_key`. Put the current live video's ID (not the entire URL) in `youtube_video_id`. This version uses the documented REST streaming endpoint `GET https://youtube.googleapis.com/youtube/v3/liveChat/messages/stream`, with a page token on reconnect. It does not use polling. API-key authentication is for accessible public chats; private/member-only chats may require OAuth, not implemented here. API quotas still apply.
- Twitch: register a public app at https://dev.twitch.tv/console/apps (Chat Bot, redirect URL `http://localhost:8787`). Put its Client ID in `twitch_client_id`, and your Twitch login (no @) in `twitch_channel`. Restart and follow the device-code URL and code printed in the console. Only `user:read:chat` is requested. Tokens are held in memory; authorization is needed again when restarting. EventSub uses a fresh connection/subscription on disconnect, so some messages can be missed during reconnects. No full session transfer or persistent login yet.

## URLs
- `http://127.0.0.1:8787/` dashboard and test
- `http://127.0.0.1:8787/chat` combined overlay
- `http://127.0.0.1:8787/chat/youtube` YouTube-only
- `http://127.0.0.1:8787/chat/twitch` Twitch-only

Use platform-specific overlays where platform simulcast rules require them. Keep the console open while streaming. Stop with Ctrl+C. You can edit CSS without rebuilding. Refresh the OBS browser source to apply theme changes. The app stores the latest 100 messages in memory; overlays display up to 25, limited to the viewport.

## Verification and limitations
The incremental C++ JSON framing parser has passed standalone tests with GCC (arrays, object sequences, arbitrary chunk sizes, escaped characters and invalid input). The full Windows build, WinHTTP REST streaming response framing, live Twitch authorization, and actual OBS rendering have not been tested in this environment. This is source code, not a verified Windows release. The first run on Windows should be a local test with blank config. No performance measurements, moderation/delete handling, native platform emote images, tray interface or full donation/subscription support yet. If port 8787 is in use, close the older RuvviChat app before launching Lite.

## References
- https://developers.google.com/youtube/data/reference/rest/v3/liveChatMessages/streamList
- https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/
- https://dev.twitch.tv/docs/eventsub/handling-websocket-events/
- https://github.com/yhirose/cpp-httplib/tree/v0.18.7
- https://github.com/nlohmann/json/releases/tag/v3.12.0
