# Builds the release APK for testers (32-bit and 64-bit Android phones) and copies it to Downloads.
#
# The 32-bit native build only works on Windows because plugins/withShortNativeBuildPath.js moves
# native build folders to ~/.cxx (otherwise paths pass Windows' 260-character limit).
#
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$version = (Get-Content "$project\app.json" -Raw | ConvertFrom-Json).expo.version

Push-Location "$project\android"
try {
  .\gradlew.bat assembleRelease "-PreactNativeArchitectures=armeabi-v7a,arm64-v8a"
  if ($LASTEXITCODE -ne 0) { throw 'Gradle build failed' }
} finally {
  Pop-Location
}

$out = "$env:USERPROFILE\Downloads\PipCoach-$version.apk"
Copy-Item "$project\android\app\build\outputs\apk\release\app-release.apk" $out -Force
Write-Host "APK ready: $out"
