# Execution Production Smoke Test
# Usage: .\smoke-test.ps1 https://your-app-url.onrender.com

param($BaseUrl = "https://execution-vjen.onrender.com")

function Header($msg) {
    Write-Host "`n--- $msg ---" -ForegroundColor Cyan
}

Header "1. BASIC HEALTH CHECK"
$health = Invoke-RestMethod -Uri "$BaseUrl/health"
if ($health.status -eq "ok" -and $health.db -eq "up") {
    Write-Host "[PASS] Health status OK (DB: $($health.db), Uptime: $($health.uptime)s)" -ForegroundColor Green
} else {
    Write-Host "[FAIL] Health check failed" -ForegroundColor Red
}

Header "2. TRACEABILITY & VERSIONING"
$headers = (Invoke-WebRequest -Uri "$BaseUrl/health").Headers
if ($headers.'X-Request-Id') {
    Write-Host "[PASS] X-Request-Id present: $($headers.'X-Request-Id')" -ForegroundColor Green
}
if ($headers.'X-App-Version') {
    Write-Host "[PASS] X-App-Version present: $($headers.'X-App-Version')" -ForegroundColor Green
}

Header "3. SMART CACHING"
$apiHeaders = (Invoke-WebRequest -Uri "$BaseUrl/api/coach/status").Headers
if ($apiHeaders.'Cache-Control' -match "no-store") {
    Write-Host "[PASS] Cache-Control: no-store active on API" -ForegroundColor Green
}

Header "4. DEBUG GUARD AUTH"
try {
    Invoke-WebRequest -Uri "$BaseUrl/api/debug/simulate/plateau" -Method GET -ErrorAction Stop
    Write-Host "[FAIL] Debug route accessible without key!" -ForegroundColor Red
} catch {
    if ($_.Exception.Response.StatusCode -eq 403) {
        Write-Host "[PASS] Debug route blocked (403 Forbidden)" -ForegroundColor Green
    }
}

Header "5. RATE LIMITING (Burst Test)"
Write-Host "Firing 21 requests to /api/debug..."
$blocked = $false
for ($i=1; $i -le 21; $i++) {
    try {
        Invoke-WebRequest -Uri "$BaseUrl/api/debug/simulate/plateau" -Headers @{"x-debug-key"="STRESS_TEST"} -ErrorAction Stop > $null
    } catch {
        if ($_.Exception.Response.StatusCode -eq 429) {
            Write-Host "[PASS] Rate limit triggered after $i requests" -ForegroundColor Green
            $blocked = $true
            break
        }
    }
}
if (-not $blocked) { Write-Host "[FAIL] Rate limit NOT triggered" -ForegroundColor Red }

Header "6. ERRORS & ANONYMIZATION"
try {
   Invoke-WebRequest -Uri "$BaseUrl/api/non-existent" -Method GET -ErrorAction Stop
} catch {
   $errJson = $_.Exception.Response.Content | ConvertFrom-Json
   if ($errJson.id -and -not $errJson.stack) {
       Write-Host "[PASS] Clean JSON error returned (ID: $($errJson.id), No stack trace)" -ForegroundColor Green
   }
}

Write-Host "`n🏁 SMOKE TEST COMPLETE" -ForegroundColor Yellow
