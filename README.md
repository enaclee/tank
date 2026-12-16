# Foam Camera 0.7.0
Authorized Android camera viewer. Local ONVIF discovery returns service endpoints; ask administrator for the stream URL. Select RTSP/TCP, RTSP/UDP, or administrator-provided HTTP(S) HLS/MJPEG stream. Save cameras, navigate using side arrows, start/stop recording below video, play/export local history. No port scanning, credential guessing, audio recording or cloud upload. Passwords are session-only. URLs with query strings stay in memory; use non-secret URLs for persistent profiles. Camera switching is blocked during recording. On leaving app recording stops. Use approved VPN for remote access. Live-stream support and native recording must be tested on devices; HTTP/MJPEG recording may be unsupported. ONVIF discovery is not GetStreamUri automation. Use official recorder archive for original evidence.
Build: Actions → Android debug APK → foam-camera-debug.
References: https://github.com/videolan/vlc-android ; https://www.onvif.org/profiles/profile-s/

## Remote access
Use an administrator-issued VPN profile via Android VPN settings, or an administrator-issued HTTPS media URL from a protected NVR or media gateway. Network indicator shows Android's active network only, not reachability or authorization. The HTTPS gateway option uses existing LibVLC HTTP playback; it does not provision a server or implement WebRTC. Do not expose camera ports publicly, install unauthorized gateways, or copy employee recordings outside approved storage. Confirm retention and access rules with the employer.

Upstream references:
- https://github.com/videolan/vlc-android
- https://github.com/WireGuard/wireguard-android
- https://github.com/AlexxIT/go2rtc
- https://github.com/bluenviron/mediamtx

The server projects are design references, not bundled dependencies. Remote access requires a configured corporate service. No camera model or network configuration is assumed.

## 0.4 reliability
Fixed Java local-variable collision reported by CI run #3. Collapsible connection controls, independent player lifecycle and session generation, recording elapsed time, low-space stop threshold, archive file size, and safer camera navigation. The video engine still requires real device validation. Recording is foreground only, no automatic access attempts or credential retries. ONVIF discovery lists service endpoints only; administrator-provided stream URLs remain necessary. No WebRTC or proprietary cloud P2P client is bundled.

## 0.5
Corrected Android Lint orientation constants. Quick connection to last saved profile requires a user confirmation. Optional local credential storage uses AES-GCM with Android Keystore and binds ciphertext to the configured endpoint. Passwords are never guessed; unchecked credentials are session-only when saved. No automatic login to discovered devices, no default-password list, no unattended/background scanning. Query-bearing URLs remain session-only. ONVIF discovery is unchanged; GetStreamUri automation is not included. Uncheck and save a profile to remove its persisted credentials. Android debug build is not a production security audit.

## 0.6
Read-only ONVIF Media and Media2 profile selection and stream URI retrieval from an explicitly supplied HTTPS media-service endpoint, with assigned WS-Security UsernameToken credentials. No connection to discovered addresses automatically, no credential guessing, no redirect following, no trust-all TLS. Returned RTSP host must match the configured service host; playback uses separately entered credentials. Devices offering only HTTP SOAP, HTTP Digest-only auth, different-host stream URLs or untrusted certificates require administrator configuration/manual RTSP. Profile G replay and WebRTC are not bundled. Reference: https://github.com/onvif/specs and https://github.com/sproctor/ONVIF-Camera-Kotlin (reference only). No gateway is installed.

## 0.7 approved inventory
Import version-1 JSON files supplied by the administrator using the Android document picker. See examples/cameras.json (documentation-only, reserved example domain). The app validates schemes, rejects embedded credentials, query strings and unknown entry fields, deduplicates addresses, and requires explicit confirmation. No connections are made during import. Each device or recorder channel may have its own profile. Discovery still uses standard local ONVIF; it cannot enumerate cameras in isolated networks or non-IP cameras. Ask the administrator for the recorder's channel inventory and assigned viewer credentials. No additional network sweeps, hidden-device discovery or automatic password attempts.
