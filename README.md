# Foam Camera
Android viewer for authorized workplace cameras. Local ONVIF discovery only, manual administrator-provided RTSP URL and credentials, local video recording and export. No credentials in the repository. No password guessing, no internet scanning, no audio monitoring, no cloud upload.

Build: GitHub Actions → Android debug APK → foam-camera-debug. Android 8+. Camera compatibility and recording need physical device testing. ONVIF endpoints are not stream URLs. Outside the workplace, use an administrator-approved VPN. Keep original recorder footage separately. Recording stops when the activity leaves the foreground. Export only approved footage.
