@echo off
setlocal DisableDelayedExpansion
where node.exe >nul 2>nul
if errorlevel 1 (
  echo FAIL: Zainstaluj Node.js 24 LTS i otworz ponownie CMD.
  exit /b 1
)
if not exist "%~dp0tests\run-windows.cjs" (
  echo FAIL: Umiesc ten plik w glownym folderze rozpakowanej paczki Knowledge Capsule Plugin 1.1.0.
  exit /b 1
)
pushd "%~dp0"
node.exe tests\run-windows.cjs %*
set "KC_PLUGIN_EXIT=%errorlevel%"
popd
exit /b %KC_PLUGIN_EXIT%
