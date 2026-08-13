# Probe which thinking / effort parameters an OpenAI-compatible gateway accepts.
# Reads the API key from the DSH credentials file at runtime and never prints it.
param(
  [string]$Model = 'deepseek-v4-flash-ga-260731',
  [string]$BaseUrl = 'https://ark.cn-beijing.volces.com/api/coding/v3',
  [string]$KeyRef = 'HUOSAN_API_KEY'
)

$ErrorActionPreference = 'Continue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor [Net.SecurityProtocolType]::Tls13

# --- locate the key without printing it ---
$dshHome = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $env:USERPROFILE '.dsh' }
$credFile = Join-Path $dshHome '.credentials.yaml'
$match = Select-String -Path $credFile -Pattern ("^\s*" + [regex]::Escape($KeyRef) + "\s*:\s*(.+?)\s*$") | Select-Object -First 1
if (-not $match) { Write-Host ("ERROR: " + $KeyRef + " not found in credentials file"); exit 2 }
$key = ($match.Line -split ':', 2)[1].Trim().Trim('"').Trim("'")
if ([string]::IsNullOrEmpty($key)) { Write-Host ("ERROR: " + $KeyRef + " is empty"); exit 2 }

$headers = @{ Authorization = "Bearer $key"; 'Content-Type' = 'application/json' }

function New-Messages {
  return @(
    @{ role = 'system'; content = 'You are a concise assistant.' },
    @{ role = 'user'; content = 'Reply with exactly: OK' }
  )
}

function New-DeveloperMessages {
  return @(
    @{ role = 'developer'; content = 'You are a concise assistant.' },
    @{ role = 'user'; content = 'Reply with exactly: OK' }
  )
}

$probes = @(
  @{ Name = 'A  baseline (no thinking params)'; Extra = @{} },
  @{ Name = 'B  reasoning_effort=high (OpenAI dialect)'; Extra = @{ reasoning_effort = 'high' } },
  @{ Name = 'C  reasoning_effort=max (OpenAI dialect)'; Extra = @{ reasoning_effort = 'max' } },
  @{ Name = 'D  thinking.type=enabled + reasoning_effort=high (DeepSeek dialect)'; Extra = @{ thinking = @{ type = 'enabled' }; reasoning_effort = 'high' } },
  @{ Name = 'E  thinking.type=enabled alone (DeepSeek dialect)'; Extra = @{ thinking = @{ type = 'enabled' } } },
  @{ Name = 'F  thinking.type=disabled alone'; Extra = @{ thinking = @{ type = 'disabled' } } },
  @{ Name = 'G  developer system role + reasoning_effort=high'; Extra = @{ reasoning_effort = 'high' }; Messages = (New-DeveloperMessages) }
)

Write-Host ("Probing model: " + $Model)
Write-Host ("Endpoint:      " + $BaseUrl + "/chat/completions")
Write-Host ''

foreach ($p in $probes) {
  Write-Host ('=== ' + $p.Name + ' ===')
  $body = @{
    model = $Model
    messages = if ($p.Messages) { $p.Messages } else { New-Messages }
    max_completion_tokens = 256
  }
  foreach ($k in $p.Extra.Keys) { $body[$k] = $p.Extra[$k] }
  $json = $body | ConvertTo-Json -Depth 8
  try {
    $r = Invoke-RestMethod -Uri ($BaseUrl + '/chat/completions') -Method Post -Headers $headers -Body $json -TimeoutSec 90
    $choice = $r.choices[0]
    $msg = $choice.message
    $reasoning = $msg.reasoning_content
    $hasReasoning = $null -ne $reasoning -and $reasoning.ToString().Length -gt 0
    Write-Host ('  HTTP 200 | finish=' + $choice.finish_reason + ' | reasoning_content=' + $(if ($hasReasoning) { 'PRESENT' } else { 'absent' }))
    if ($r.usage) { Write-Host ('  usage=' + ($r.usage | ConvertTo-Json -Compress)) }
    $content = $msg.content
    if ($content) {
      $text = $content.ToString()
      Write-Host ('  content: ' + $text.Substring(0, [Math]::Min(120, $text.Length)))
    }
  } catch {
    $resp = $_.Exception.Response
    if ($resp) {
      Write-Host ('  HTTP ' + [int]$resp.StatusCode)
      try {
        $sr = New-Object System.IO.StreamReader($resp.GetResponseStream())
        $errBody = $sr.ReadToEnd()
        Write-Host ('  error: ' + $errBody.Substring(0, [Math]::Min(400, $errBody.Length)))
      } catch {
        Write-Host '  (error body unreadable)'
      }
    } else {
      Write-Host ('  TRANSPORT FAILURE: ' + $_.Exception.Message)
    }
  }
  Write-Host ''
}

Write-Host 'Done. Interpretation:'
Write-Host '  A 200 + reasoning_content PRESENT -> the model already reasons by default on this endpoint.'
Write-Host '  B/C 200  -> accepts OpenAI-dialect reasoning_effort (high/max).'
Write-Host '  D/E 200  -> accepts the DeepSeek dialect (thinking.type + reasoning_effort).'
Write-Host '  F 200    -> thinking can be explicitly turned off via thinking.type=disabled.'
Write-Host '  G 200    -> accepts the developer system role for a reasoning request; a 400 here means'
Write-Host '             the gateway needs compat.supportsDeveloperRole: false (or a gateway preset).'
Write-Host '  400 InvalidParameter naming a field -> that field is NOT accepted.'
