# Copyright 2026 PengyuW007
# https://github.com/PengyuW007/arguslens
# SPDX-License-Identifier: MPL-2.0

# Read local prerequisites only. Never enroll a key or change device settings.
$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
    throw 'Run this diagnostic on the Windows desktop being evaluated.'
}
$version = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
$build = [int]$version.CurrentBuildNumber
$revision = [int]$version.UBR
$vbs = $null
$hvci = $null
$tpmReady = $null
try {
    $guard = Get-CimInstance -Namespace 'root\Microsoft\Windows\DeviceGuard' -ClassName Win32_DeviceGuard
    $vbs = $guard.VirtualizationBasedSecurityStatus -eq 2
    $hvci = $guard.SecurityServicesRunning -contains 2
} catch {
    Write-Warning 'VBS and memory integrity status unavailable.'
}
try {
    $tpmReady = (Get-Tpm).TpmReady
} catch {
    Write-Warning 'TPM status unavailable.'
}
[pscustomobject]@{
    build = "$build.$revision"
    meetsBuildFloor = ($build -gt 26100 -or ($build -eq 26100 -and $revision -ge 2314))
    vbsRunning = $vbs
    memoryIntegrityRunning = $hvci
    tpmReady = $tpmReady
    attestationVerified = $false
} | ConvertTo-Json
