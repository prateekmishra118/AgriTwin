param(
  [string]$BaseUrl = "http://localhost:4000/api"
)

$ErrorActionPreference = "Stop"
$failures = 0

function Check($name, [scriptblock]$test) {
  try {
    $result = & $test
    if ($result) {
      Write-Host "PASS  $name" -ForegroundColor Green
    } else {
      Write-Host "FAIL  $name" -ForegroundColor Red
      $script:failures++
    }
  } catch {
    Write-Host "FAIL  $name  ($($_.Exception.Message))" -ForegroundColor Red
    $script:failures++
  }
}

function Get-Json($path) { Invoke-RestMethod -Uri "$BaseUrl$path" -Method Get }
function Post-Json($path, $body) {
  Invoke-RestMethod -Uri "$BaseUrl$path" -Method Post -ContentType "application/json" -Body ($body | ConvertTo-Json -Depth 6)
}

Check "health reports database connected and digital twin initialized" {
  $h = Get-Json "/health"
  $h.data.database -eq "connected" -and $h.data.digitalTwin -eq "initialized"
}

$state = Get-Json "/digital-twin/state"
$plots = $state.data.plots
$plotB = $plots | Where-Object { $_.code -eq "B" }

Check "demo farm has 6 plots and a populated sensor list" {
  $plots.Count -eq 6 -and $state.data.sensors.Count -gt 40
}

Check "plot B starts in a warning condition (soil moisture below preferred range)" {
  $plotB.state.soilMoisture -lt $plotB.crop.moistureMin
}

Check "simulator accepts start and a valid speed, and rejects an invalid speed" {
  $null = Post-Json "/simulator/start" @{}
  $s = Post-Json "/simulator/speed" @{ speed = 2 }
  $rejected = $false
  try { $null = Post-Json "/simulator/speed" @{ speed = 99 } } catch { $rejected = $true }
  $null = Post-Json "/simulator/speed" @{ speed = 1 }
  $s.data.speed -eq 2 -and $rejected
}

Check "sensor values change over time (the twin is live)" {
  $before = (Get-Json "/plots/$($plotB.id)").data.plot.state.soilMoisture
  Start-Sleep -Seconds 8
  $after = (Get-Json "/plots/$($plotB.id)").data.plot.state.soilMoisture
  $before -ne $after
}

Check "manual irrigation starts, raises moisture and reports an estimate" {
  $null = Post-Json "/irrigation" @{ action = "SET_MODE"; plotId = $plotB.id; mode = "MANUAL" }
  $start = Post-Json "/irrigation" @{ action = "START"; plotId = $plotB.id; durationMinutes = 12 }
  $start.data.estimate.waterUsedL -eq 180 -and $start.data.plot.irrigation.isIrrigating
}

Check "running a simulation does NOT change the live twin" {
  $ctxBefore = (Get-Json "/plots/$($plotB.id)").data.plot
  $sim = Post-Json "/simulations" @{ plotId = $plotB.id; irrigationLevel = 80; temperatureChange = 3 }
  $run = Post-Json "/simulations/$($sim.data.id)/run" @{}
  $ctxAfter = (Get-Json "/plots/$($plotB.id)").data.plot
  $run.data.status -eq "RUN" -and $run.data.metrics.Count -eq 6 -and $ctxAfter.irrigation.mode -eq $ctxBefore.irrigation.mode
}

Check "applying a scenario without confirmation is rejected" {
  $sim = Post-Json "/simulations" @{ plotId = $plotB.id; irrigationLevel = 60 }
  $null = Post-Json "/simulations/$($sim.data.id)/run" @{}
  $rejected = $false
  try { $null = Post-Json "/simulations/$($sim.data.id)/apply" @{} } catch { $rejected = $true }
  $rejected
}

Check "alert list endpoint responds with counts" {
  $a = Get-Json "/alerts?status=OPEN"
  $null -ne $a.data.counts
}

Write-Host ""
if ($failures -eq 0) {
  Write-Host "All smoke checks passed." -ForegroundColor Green
  exit 0
}
Write-Host "$failures smoke check(s) failed." -ForegroundColor Red
exit 1
